package securebank.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import securebank.model.Account;
import securebank.model.DepositRequest;
import securebank.model.Transaction;
import securebank.model.User;
import securebank.repository.AccountRepository;
import securebank.repository.DepositRequestRepository;
import securebank.repository.TransactionRepository;
import securebank.repository.UserRepository;
import securebank.security.AdminConfig;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    private static final double INSTANT_DEPOSIT_LIMIT = 10000.0;
    private static final double STANDARD_DAILY_TRANSFER_LIMIT = 100000.0;

    // Senior Citizen (Age > 55) extra security thresholds
    private static final double SENIOR_INSTANT_WITHDRAW_LIMIT = 10000.0;
    private static final double SENIOR_INSTANT_TRANSFER_LIMIT = 25000.0;
    private static final double SENIOR_DAILY_TRANSFER_LIMIT = 50000.0;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    @Autowired
    private DepositRequestRepository depositRequestRepository;

    @Autowired
    private AdminConfig adminConfig;

    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    private Long getAuthenticatedUserId(HttpServletRequest httpRequest) {
        Object attr = httpRequest.getAttribute("userId");
        return (attr instanceof Long) ? (Long) attr : null;
    }

    private String getAuthenticatedUserEmail(HttpServletRequest httpRequest) {
        Object attr = httpRequest.getAttribute("userEmail");
        return (attr instanceof String) ? (String) attr : null;
    }

    private Double parseAmount(Object amountObj) {
        if (amountObj == null) return null;
        try {
            return Double.valueOf(amountObj.toString());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private String extractRemark(Object remarkObj) {
        if (remarkObj == null) return null;
        String text = remarkObj.toString().trim();
        if (text.isEmpty()) return null;
        return text.length() > 180 ? text.substring(0, 180) : text;
    }

    private double getTransferredTodayIST(String accountNumber) {
        LocalDateTime startOfDay = LocalDate.now(IST).atStartOfDay();
        LocalDateTime endOfDay = startOfDay.plusDays(1);
        List<Transaction> todaysTransfers = transactionRepository
                .findByAccountNumberAndTypeAndTimestampBetween(
                        accountNumber, "TRANSFER_SENT", startOfDay, endOfDay);

        return todaysTransfers.stream()
                .mapToDouble(Transaction::getAmount)
                .sum();
    }

    // Verify 4-digit Transaction PIN
    private ResponseEntity<?> validateTransactionPin(User user, Object pinObj) {
        if (user.getTransactionPin() == null || user.getTransactionPin().isEmpty()) {
            return ResponseEntity.badRequest().body(
                    "Please set your 4-digit Transaction PIN first (Profile Menu -> Set 4-Digit PIN).");
        }
        String pin = pinObj != null ? pinObj.toString().trim() : "";
        if (!pin.matches("\\d{4}")) {
            return ResponseEntity.badRequest().body("Please enter your valid 4-digit Transaction PIN!");
        }
        if (!passwordEncoder.matches(pin, user.getTransactionPin())) {
            return ResponseEntity.status(401).body("Incorrect 4-digit Transaction PIN!");
        }
        return null;
    }

    // 1. Create a Bank Account
    @PostMapping("/create/{userId}")
    public ResponseEntity<?> createAccount(@PathVariable Long userId,
                                           HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        if (authUserId == null || !authUserId.equals(userId)) {
            return ResponseEntity.status(403).body("Access denied! You can only create an account for yourself.");
        }

        Optional<User> userOptional = userRepository.findById(authUserId);
        if (userOptional.isEmpty()) {
            return ResponseEntity.status(404).body("User not found!");
        }

        if (accountRepository.findByUserId(authUserId).isPresent()) {
            return ResponseEntity.badRequest().body("Account already exists for this user!");
        }

        Account account = new Account();
        account.setUser(userOptional.get());
        account.setAccountNumber("SB" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        account.setBalance(0.0);

        Account savedAccount = accountRepository.save(account);
        return ResponseEntity.ok(savedAccount);
    }

    // 2. Get Account Details & Balance
    @GetMapping("/{userId}")
    public ResponseEntity<?> getAccount(@PathVariable Long userId,
                                        HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        if (authUserId == null || !authUserId.equals(userId)) {
            return ResponseEntity.status(403).body("Access denied! You can only view your own account.");
        }

        Optional<Account> accountOptional = accountRepository.findByUserId(authUserId);
        if (accountOptional.isEmpty()) {
            return ResponseEntity.status(404).body("Account not found for this user!");
        }
        return ResponseEntity.ok(accountOptional.get());
    }

    // 3. Deposit Money (<= 10,000 instant with PIN; > 10,000 requires Bank Admin approval)
    @PostMapping("/deposit")
    public ResponseEntity<?> deposit(@RequestBody Map<String, Object> request,
                                     HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        String accountNumber = request.get("accountNumber") != null
                ? request.get("accountNumber").toString().trim()
                : "";
        Double amount = parseAmount(request.get("amount"));
        String remark = extractRemark(request.get("remark"));

        if (accountNumber.isEmpty()) {
            return ResponseEntity.badRequest().body("Account number is required!");
        }
        if (amount == null || amount <= 0) {
            return ResponseEntity.badRequest().body("Deposit amount must be greater than 0!");
        }

        Optional<Account> accountOptional = accountRepository.findByAccountNumber(accountNumber);
        if (accountOptional.isEmpty()) {
            return ResponseEntity.status(404).body("Account not found!");
        }

        Account account = accountOptional.get();
        if (authUserId == null || !account.getUser().getId().equals(authUserId)) {
            return ResponseEntity.status(403).body("Access denied! You can only deposit into your own account.");
        }

        ResponseEntity<?> pinError = validateTransactionPin(account.getUser(), request.get("pin"));
        if (pinError != null) return pinError;

        if (amount > INSTANT_DEPOSIT_LIMIT) {
            DepositRequest approvalReq = new DepositRequest(
                    account.getUser().getId(),
                    account.getUser().getFullName(),
                    account.getAccountNumber(),
                    amount,
                    "DEPOSIT",
                    null,
                    remark
            );
            depositRequestRepository.save(approvalReq);
            return ResponseEntity.ok(
                    "Deposit request of ₹" + amount + " submitted! Waiting for Bank Admin approval (above ₹10,000).");
        }

        account.setBalance(account.getBalance() + amount);
        accountRepository.save(account);
        transactionRepository.save(new Transaction(
                account.getAccountNumber(),
                "DEPOSIT",
                amount,
                "Self Deposit",
                remark
        ));

        return ResponseEntity.ok("Deposit successful! New balance: ₹" + account.getBalance());
    }

    // 4. Withdraw Money (PIN required; Senior Citizens > 55 need Admin approval above Rs. 10,000)
    @PostMapping("/withdraw")
    public ResponseEntity<?> withdraw(@RequestBody Map<String, Object> request,
                                      HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        String accountNumber = request.get("accountNumber") != null
                ? request.get("accountNumber").toString().trim()
                : "";
        Double amount = parseAmount(request.get("amount"));
        String remark = extractRemark(request.get("remark"));

        if (accountNumber.isEmpty()) {
            return ResponseEntity.badRequest().body("Account number is required!");
        }
        if (amount == null || amount <= 0) {
            return ResponseEntity.badRequest().body("Withdrawal amount must be greater than 0!");
        }

        Optional<Account> accountOptional = accountRepository.findByAccountNumber(accountNumber);
        if (accountOptional.isEmpty()) {
            return ResponseEntity.status(404).body("Account not found!");
        }

        Account account = accountOptional.get();
        if (authUserId == null || !account.getUser().getId().equals(authUserId)) {
            return ResponseEntity.status(403).body("Access denied! You can only withdraw from your own account.");
        }

        ResponseEntity<?> pinError = validateTransactionPin(account.getUser(), request.get("pin"));
        if (pinError != null) return pinError;

        if (account.getBalance() < amount) {
            return ResponseEntity.badRequest().body("Insufficient balance!");
        }

        // Senior Citizen Protection (Age > 55): Withdrawals > Rs. 10,000 require Bank Admin approval
        if (account.getUser().checkSeniorCitizen() && amount > SENIOR_INSTANT_WITHDRAW_LIMIT) {
            DepositRequest approvalReq = new DepositRequest(
                    account.getUser().getId(),
                    account.getUser().getFullName(),
                    account.getAccountNumber(),
                    amount,
                    "WITHDRAW",
                    null,
                    remark
            );
            depositRequestRepository.save(approvalReq);
            return ResponseEntity.ok(
                    "Senior Citizen Protection: Withdrawal request of ₹" + amount
                            + " submitted for Bank Admin approval (above ₹10,000).");
        }

        account.setBalance(account.getBalance() - amount);
        accountRepository.save(account);
        transactionRepository.save(new Transaction(
                account.getAccountNumber(),
                "WITHDRAW",
                amount,
                "Self Withdrawal",
                remark
        ));

        return ResponseEntity.ok("Withdrawal successful! New balance: ₹" + account.getBalance());
    }

    // 5. Transfer Money (PIN + Daily Limit + Senior 55+ Approval above Rs. 25,000 & Rs. 50k/day limit)
    @Transactional
    @PostMapping("/transfer")
    public ResponseEntity<?> transfer(@RequestBody Map<String, Object> request,
                                      HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        String fromAccountNumber = request.get("fromAccountNumber") != null
                ? request.get("fromAccountNumber").toString().trim()
                : "";
        String toAccountNumber = request.get("toAccountNumber") != null
                ? request.get("toAccountNumber").toString().trim()
                : "";
        Double amount = parseAmount(request.get("amount"));
        String remark = extractRemark(request.get("remark"));

        if (fromAccountNumber.isEmpty() || toAccountNumber.isEmpty()) {
            return ResponseEntity.badRequest().body("Both sender and receiver account numbers are required!");
        }
        if (amount == null || amount <= 0) {
            return ResponseEntity.badRequest().body("Transfer amount must be greater than 0!");
        }
        if (fromAccountNumber.equalsIgnoreCase(toAccountNumber)) {
            return ResponseEntity.badRequest().body("Cannot transfer money to the same account!");
        }

        Optional<Account> fromAccountOpt = accountRepository.findByAccountNumber(fromAccountNumber);
        if (fromAccountOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Sender account not found!");
        }

        Account fromAccount = fromAccountOpt.get();
        if (authUserId == null || !fromAccount.getUser().getId().equals(authUserId)) {
            return ResponseEntity.status(403).body("Access denied! You can only transfer from your own account.");
        }

        ResponseEntity<?> pinError = validateTransactionPin(fromAccount.getUser(), request.get("pin"));
        if (pinError != null) return pinError;

        boolean isSenior = fromAccount.getUser().checkSeniorCitizen();
        double dailyLimit = isSenior ? SENIOR_DAILY_TRANSFER_LIMIT : STANDARD_DAILY_TRANSFER_LIMIT;
        double transferredToday = getTransferredTodayIST(fromAccount.getAccountNumber());

        if (transferredToday + amount > dailyLimit) {
            double remaining = Math.max(0.0, dailyLimit - transferredToday);
            String limitLabel = isSenior ? "₹50,000 (Senior Citizen Protection)" : "₹1,00,000";
            return ResponseEntity.badRequest().body(
                    "Daily transfer limit of " + limitLabel + " exceeded! Remaining limit today: ₹" + remaining);
        }

        Optional<Account> toAccountOpt = accountRepository.findByAccountNumber(toAccountNumber);
        if (toAccountOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Receiver account not found!");
        }

        Account toAccount = toAccountOpt.get();

        if (fromAccount.getBalance() < amount) {
            return ResponseEntity.badRequest().body("Insufficient balance!");
        }

        // Senior Citizen Protection (Age > 55): Transfers > Rs. 25,000 require Bank Admin approval
        if (isSenior && amount > SENIOR_INSTANT_TRANSFER_LIMIT) {
            DepositRequest approvalReq = new DepositRequest(
                    fromAccount.getUser().getId(),
                    fromAccount.getUser().getFullName(),
                    fromAccount.getAccountNumber(),
                    amount,
                    "TRANSFER",
                    toAccount.getAccountNumber(),
                    remark
            );
            depositRequestRepository.save(approvalReq);
            return ResponseEntity.ok(
                    "Senior Citizen Protection: Transfer request of ₹" + amount + " to "
                            + toAccount.getAccountNumber() + " submitted for Bank Admin approval (above ₹25,000).");
        }

        fromAccount.setBalance(fromAccount.getBalance() - amount);
        toAccount.setBalance(toAccount.getBalance() + amount);

        accountRepository.save(fromAccount);
        accountRepository.save(toAccount);

        String receiverLabel = toAccount.getUser().getFullName() + " (" + toAccount.getAccountNumber() + ")";
        String senderLabel = fromAccount.getUser().getFullName() + " (" + fromAccount.getAccountNumber() + ")";

        transactionRepository.save(new Transaction(
                fromAccount.getAccountNumber(), "TRANSFER_SENT", amount, receiverLabel, remark));
        transactionRepository.save(new Transaction(
                toAccount.getAccountNumber(), "TRANSFER_RECEIVED", amount, senderLabel, remark));

        return ResponseEntity.ok("Transfer successful! New balance: ₹" + fromAccount.getBalance());
    }

    // 6. Get Transaction History (Own Account Only)
    @GetMapping("/{accountNumber}/transactions")
    public ResponseEntity<?> getTransactions(@PathVariable String accountNumber,
                                             HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        Optional<Account> accountOptional = accountRepository.findByAccountNumber(accountNumber.trim());
        if (accountOptional.isEmpty()) {
            return ResponseEntity.status(404).body("Account not found!");
        }

        Account account = accountOptional.get();
        if (authUserId == null || !account.getUser().getId().equals(authUserId)) {
            return ResponseEntity.status(403).body("Access denied! You can only view your own transactions.");
        }

        List<Transaction> transactions = transactionRepository
                .findByAccountNumberOrderByTimestampDesc(account.getAccountNumber());
        return ResponseEntity.ok(transactions);
    }

    // 7. Customer: View Own Approval Requests (Deposits > 10k, Senior Withdrawals > 10k & Transfers > 25k)
    @GetMapping("/deposit-requests")
    public ResponseEntity<?> getMyApprovalRequests(HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        if (authUserId == null) {
            return ResponseEntity.status(401).body("Unauthorized!");
        }
        return ResponseEntity.ok(depositRequestRepository.findByUserIdOrderByRequestedAtDesc(authUserId));
    }

    // 8. Admin: View All Pending Approval Requests
    @GetMapping("/admin/pending-deposits")
    public ResponseEntity<?> getPendingRequests(HttpServletRequest httpRequest) {
        String email = getAuthenticatedUserEmail(httpRequest);
        if (!adminConfig.isAdmin(email)) {
            return ResponseEntity.status(403).body("Admin access required!");
        }
        return ResponseEntity.ok(depositRequestRepository.findByStatusOrderByRequestedAtDesc("PENDING"));
    }

    // 9. Admin: Approve Pending Request (Handles DEPOSIT, WITHDRAW, and TRANSFER atomically)
    @Transactional
    @PostMapping("/admin/deposits/{requestId}/approve")
    public ResponseEntity<?> approveRequest(@PathVariable Long requestId,
                                            HttpServletRequest httpRequest) {
        String email = getAuthenticatedUserEmail(httpRequest);
        if (!adminConfig.isAdmin(email)) {
            return ResponseEntity.status(403).body("Admin access required!");
        }

        Optional<DepositRequest> reqOpt = depositRequestRepository.findById(requestId);
        if (reqOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Approval request not found!");
        }

        DepositRequest approvalReq = reqOpt.get();
        if (!"PENDING".equals(approvalReq.getStatus())) {
            return ResponseEntity.badRequest().body("This request has already been processed!");
        }

        Optional<Account> accOpt = accountRepository.findByAccountNumber(approvalReq.getAccountNumber());
        if (accOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Customer account not found!");
        }

        Account account = accOpt.get();
        String type = approvalReq.getRequestType();
        String successMsg;

        if ("WITHDRAW".equalsIgnoreCase(type)) {
            if (account.getBalance() < approvalReq.getAmount()) {
                return ResponseEntity.badRequest().body("Cannot approve: Customer has insufficient balance!");
            }
            account.setBalance(account.getBalance() - approvalReq.getAmount());
            accountRepository.save(account);
            transactionRepository.save(new Transaction(
                    account.getAccountNumber(),
                    "WITHDRAW",
                    approvalReq.getAmount(),
                    "Admin Approved Withdrawal",
                    approvalReq.getRemark()
            ));
            successMsg = "Approved! ₹" + approvalReq.getAmount() + " withdrawn from " + account.getAccountNumber();

        } else if ("TRANSFER".equalsIgnoreCase(type)) {
            if (approvalReq.getToAccountNumber() == null || approvalReq.getToAccountNumber().isEmpty()) {
                return ResponseEntity.badRequest().body("Receiver account number is missing!");
            }
            Optional<Account> toAccOpt = accountRepository.findByAccountNumber(approvalReq.getToAccountNumber());
            if (toAccOpt.isEmpty()) {
                return ResponseEntity.status(404).body("Receiver account not found!");
            }
            if (account.getBalance() < approvalReq.getAmount()) {
                return ResponseEntity.badRequest().body("Cannot approve: Sender has insufficient balance!");
            }

            boolean isSenior = account.getUser().checkSeniorCitizen();
            double dailyLimit = isSenior ? SENIOR_DAILY_TRANSFER_LIMIT : STANDARD_DAILY_TRANSFER_LIMIT;
            if (getTransferredTodayIST(account.getAccountNumber()) + approvalReq.getAmount() > dailyLimit) {
                return ResponseEntity.badRequest().body("Cannot approve: Daily transfer limit would be exceeded!");
            }

            Account toAccount = toAccOpt.get();
            account.setBalance(account.getBalance() - approvalReq.getAmount());
            toAccount.setBalance(toAccount.getBalance() + approvalReq.getAmount());

            accountRepository.save(account);
            accountRepository.save(toAccount);

            String receiverLabel = toAccount.getUser().getFullName() + " (" + toAccount.getAccountNumber() + ")";
            String senderLabel = account.getUser().getFullName() + " (" + account.getAccountNumber() + ")";

            transactionRepository.save(new Transaction(
                    account.getAccountNumber(), "TRANSFER_SENT", approvalReq.getAmount(), receiverLabel, approvalReq.getRemark()));
            transactionRepository.save(new Transaction(
                    toAccount.getAccountNumber(), "TRANSFER_RECEIVED", approvalReq.getAmount(), senderLabel, approvalReq.getRemark()));

            successMsg = "Approved! ₹" + approvalReq.getAmount() + " transferred from "
                    + account.getAccountNumber() + " to " + toAccount.getAccountNumber();

        } else {
            // Default: DEPOSIT
            account.setBalance(account.getBalance() + approvalReq.getAmount());
            accountRepository.save(account);
            transactionRepository.save(new Transaction(
                    account.getAccountNumber(),
                    "DEPOSIT",
                    approvalReq.getAmount(),
                    "Admin Approved Deposit",
                    approvalReq.getRemark()
            ));
            successMsg = "Approved! ₹" + approvalReq.getAmount() + " credited to " + account.getAccountNumber();
        }

        approvalReq.setStatus("APPROVED");
        approvalReq.setProcessedAt(LocalDateTime.now(IST));
        depositRequestRepository.save(approvalReq);

        return ResponseEntity.ok(successMsg);
    }

    // 10. Admin: Reject Pending Request
    @PostMapping("/admin/deposits/{requestId}/reject")
    public ResponseEntity<?> rejectRequest(@PathVariable Long requestId,
                                           HttpServletRequest httpRequest) {
        String email = getAuthenticatedUserEmail(httpRequest);
        if (!adminConfig.isAdmin(email)) {
            return ResponseEntity.status(403).body("Admin access required!");
        }

        Optional<DepositRequest> reqOpt = depositRequestRepository.findById(requestId);
        if (reqOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Approval request not found!");
        }

        DepositRequest approvalReq = reqOpt.get();
        if (!"PENDING".equals(approvalReq.getStatus())) {
            return ResponseEntity.badRequest().body("This request has already been processed!");
        }

        approvalReq.setStatus("REJECTED");
        approvalReq.setProcessedAt(LocalDateTime.now(IST));
        depositRequestRepository.save(approvalReq);

        return ResponseEntity.ok(approvalReq.getRequestType() + " request rejected.");
    }
}