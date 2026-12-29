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
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private static final double INSTANT_DEPOSIT_LIMIT = 10000.0;
    private static final double DAILY_TRANSFER_LIMIT = 100000.0;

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

    // Verify 4-digit Transaction PIN (returns null if valid, or error ResponseEntity)
    private ResponseEntity<?> validateTransactionPin(User user, Object pinObj) {
        if (user.getTransactionPin() == null || user.getTransactionPin().isEmpty()) {
            return ResponseEntity.badRequest().body(
                    "Please set your 4-digit Transaction PIN first (Profile Menu -> Set/Change PIN).");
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

    // 1. Create a Bank Account for the Authenticated User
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

    // 2. Get Account Details & Balance (Own Account Only)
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

    // 3. Deposit Money (<= 10,000 instant with PIN; > 10,000 goes to Admin Approval with PIN)
    @PostMapping("/deposit")
    public ResponseEntity<?> deposit(@RequestBody Map<String, Object> request,
                                     HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        String accountNumber = request.get("accountNumber") != null
                ? request.get("accountNumber").toString().trim()
                : "";
        Double amount = parseAmount(request.get("amount"));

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

        // Verify 4-digit Transaction PIN
        ResponseEntity<?> pinError = validateTransactionPin(account.getUser(), request.get("pin"));
        if (pinError != null) return pinError;

        // Deposits above Rs. 10,000 require Bank Admin approval
        if (amount > INSTANT_DEPOSIT_LIMIT) {
            DepositRequest depositReq = new DepositRequest(
                    account.getUser().getId(),
                    account.getUser().getFullName(),
                    account.getAccountNumber(),
                    amount
            );
            depositRequestRepository.save(depositReq);
            return ResponseEntity.ok(
                    "Deposit request of ₹" + amount + " submitted! Waiting for Bank Admin approval (above ₹10,000).");
        }

        // Deposits <= Rs. 10,000 are credited instantly after PIN verification
        account.setBalance(account.getBalance() + amount);
        accountRepository.save(account);
        transactionRepository.save(new Transaction(account.getAccountNumber(), "DEPOSIT", amount));

        return ResponseEntity.ok("Deposit successful! New balance: ₹" + account.getBalance());
    }

    // 4. Withdraw Money (requires 4-digit Transaction PIN)
    @PostMapping("/withdraw")
    public ResponseEntity<?> withdraw(@RequestBody Map<String, Object> request,
                                      HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        String accountNumber = request.get("accountNumber") != null
                ? request.get("accountNumber").toString().trim()
                : "";
        Double amount = parseAmount(request.get("amount"));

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

        // Verify 4-digit Transaction PIN
        ResponseEntity<?> pinError = validateTransactionPin(account.getUser(), request.get("pin"));
        if (pinError != null) return pinError;

        if (account.getBalance() < amount) {
            return ResponseEntity.badRequest().body("Insufficient balance!");
        }

        account.setBalance(account.getBalance() - amount);
        accountRepository.save(account);
        transactionRepository.save(new Transaction(account.getAccountNumber(), "WITHDRAW", amount));

        return ResponseEntity.ok("Withdrawal successful! New balance: ₹" + account.getBalance());
    }

    // 5. Transfer Money (requires 4-digit PIN + Rs. 1,00,000 daily transfer limit + Atomic Transaction)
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

        // Verify 4-digit Transaction PIN
        ResponseEntity<?> pinError = validateTransactionPin(fromAccount.getUser(), request.get("pin"));
        if (pinError != null) return pinError;

        // Enforce Rs. 1,00,000 per-day transfer limit
        LocalDateTime startOfDay = LocalDate.now().atStartOfDay();
        LocalDateTime endOfDay = startOfDay.plusDays(1);
        List<Transaction> todaysTransfers = transactionRepository
                .findByAccountNumberAndTypeAndTimestampBetween(
                        fromAccount.getAccountNumber(), "TRANSFER_SENT", startOfDay, endOfDay);

        double transferredToday = todaysTransfers.stream()
                .mapToDouble(Transaction::getAmount)
                .sum();

        if (transferredToday + amount > DAILY_TRANSFER_LIMIT) {
            double remaining = Math.max(0.0, DAILY_TRANSFER_LIMIT - transferredToday);
            return ResponseEntity.badRequest().body(
                    "Daily transfer limit of ₹1,00,000 exceeded! Remaining limit today: ₹" + remaining);
        }

        Optional<Account> toAccountOpt = accountRepository.findByAccountNumber(toAccountNumber);
        if (toAccountOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Receiver account not found!");
        }

        Account toAccount = toAccountOpt.get();

        if (fromAccount.getBalance() < amount) {
            return ResponseEntity.badRequest().body("Insufficient balance!");
        }

        fromAccount.setBalance(fromAccount.getBalance() - amount);
        toAccount.setBalance(toAccount.getBalance() + amount);

        accountRepository.save(fromAccount);
        accountRepository.save(toAccount);

        transactionRepository.save(new Transaction(fromAccount.getAccountNumber(), "TRANSFER_SENT", amount));
        transactionRepository.save(new Transaction(toAccount.getAccountNumber(), "TRANSFER_RECEIVED", amount));

        return ResponseEntity.ok("Transfer successful! New balance: ₹" + fromAccount.getBalance());
    }

    // 6. Get Transaction History for Own Account Only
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

    // 7. Customer: View Own Deposit Approval Requests
    @GetMapping("/deposit-requests")
    public ResponseEntity<?> getMyDepositRequests(HttpServletRequest httpRequest) {
        Long authUserId = getAuthenticatedUserId(httpRequest);
        if (authUserId == null) {
            return ResponseEntity.status(401).body("Unauthorized!");
        }
        return ResponseEntity.ok(depositRequestRepository.findByUserIdOrderByRequestedAtDesc(authUserId));
    }

    // 8. Admin: View All Pending Deposit Requests (> Rs. 10,000)
    @GetMapping("/admin/pending-deposits")
    public ResponseEntity<?> getPendingDeposits(HttpServletRequest httpRequest) {
        String email = getAuthenticatedUserEmail(httpRequest);
        if (!adminConfig.isAdmin(email)) {
            return ResponseEntity.status(403).body("Admin access required!");
        }
        return ResponseEntity.ok(depositRequestRepository.findByStatusOrderByRequestedAtDesc("PENDING"));
    }

    // 9. Admin: Approve Pending Deposit Request (Atomic Transaction)
    @Transactional
    @PostMapping("/admin/deposits/{requestId}/approve")
    public ResponseEntity<?> approveDeposit(@PathVariable Long requestId,
                                            HttpServletRequest httpRequest) {
        String email = getAuthenticatedUserEmail(httpRequest);
        if (!adminConfig.isAdmin(email)) {
            return ResponseEntity.status(403).body("Admin access required!");
        }

        Optional<DepositRequest> reqOpt = depositRequestRepository.findById(requestId);
        if (reqOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Deposit request not found!");
        }

        DepositRequest depositReq = reqOpt.get();
        if (!"PENDING".equals(depositReq.getStatus())) {
            return ResponseEntity.badRequest().body("This deposit request has already been processed!");
        }

        Optional<Account> accOpt = accountRepository.findByAccountNumber(depositReq.getAccountNumber());
        if (accOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Customer account not found!");
        }

        Account account = accOpt.get();
        account.setBalance(account.getBalance() + depositReq.getAmount());
        accountRepository.save(account);

        transactionRepository.save(new Transaction(account.getAccountNumber(), "DEPOSIT", depositReq.getAmount()));

        depositReq.setStatus("APPROVED");
        depositReq.setProcessedAt(LocalDateTime.now());
        depositRequestRepository.save(depositReq);

        return ResponseEntity.ok("Approved! ₹" + depositReq.getAmount() + " credited to " + account.getAccountNumber());
    }

    // 10. Admin: Reject Pending Deposit Request
    @PostMapping("/admin/deposits/{requestId}/reject")
    public ResponseEntity<?> rejectDeposit(@PathVariable Long requestId,
                                           HttpServletRequest httpRequest) {
        String email = getAuthenticatedUserEmail(httpRequest);
        if (!adminConfig.isAdmin(email)) {
            return ResponseEntity.status(403).body("Admin access required!");
        }

        Optional<DepositRequest> reqOpt = depositRequestRepository.findById(requestId);
        if (reqOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Deposit request not found!");
        }

        DepositRequest depositReq = reqOpt.get();
        if (!"PENDING".equals(depositReq.getStatus())) {
            return ResponseEntity.badRequest().body("This deposit request has already been processed!");
        }

        depositReq.setStatus("REJECTED");
        depositReq.setProcessedAt(LocalDateTime.now());
        depositRequestRepository.save(depositReq);

        return ResponseEntity.ok("Deposit request rejected.");
    }
}