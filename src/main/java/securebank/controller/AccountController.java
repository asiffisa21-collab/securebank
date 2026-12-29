package securebank.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import securebank.model.Account;
import securebank.model.Transaction;
import securebank.model.User;
import securebank.repository.AccountRepository;
import securebank.repository.TransactionRepository;
import securebank.repository.UserRepository;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    // Helper: Read verified userId from JWT filter
    private Long getAuthenticatedUserId(HttpServletRequest httpRequest) {
        Object attr = httpRequest.getAttribute("userId");
        return (attr instanceof Long) ? (Long) attr : null;
    }

    // Helper: Safely parse positive amount
    private Double parseAmount(Object amountObj) {
        if (amountObj == null) return null;
        try {
            return Double.valueOf(amountObj.toString());
        } catch (NumberFormatException e) {
            return null;
        }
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

    // 3. Deposit Money into Own Account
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

        account.setBalance(account.getBalance() + amount);
        accountRepository.save(account);

        transactionRepository.save(new Transaction(account.getAccountNumber(), "DEPOSIT", amount));

        return ResponseEntity.ok("Deposit successful! New balance: " + account.getBalance());
    }

    // 4. Withdraw Money from Own Account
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

        if (account.getBalance() < amount) {
            return ResponseEntity.badRequest().body("Insufficient balance!");
        }

        account.setBalance(account.getBalance() - amount);
        accountRepository.save(account);

        transactionRepository.save(new Transaction(account.getAccountNumber(), "WITHDRAW", amount));

        return ResponseEntity.ok("Withdrawal successful! New balance: " + account.getBalance());
    }

    // 5. Transfer Money Between Two Accounts (Own Sender Account Only + Atomic Transaction)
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

        return ResponseEntity.ok("Transfer successful! New sender balance: " + fromAccount.getBalance());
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

        List<Transaction> transactions = transactionRepository.findByAccountNumberOrderByTimestampDesc(account.getAccountNumber());
        return ResponseEntity.ok(transactions);
    }
}