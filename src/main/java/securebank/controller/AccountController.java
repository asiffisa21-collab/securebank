package securebank.controller;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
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

    // 1. Create a Bank Account for a User
    @PostMapping("/create/{userId}")
    public ResponseEntity<?> createAccount(@PathVariable Long userId) {
        Optional<User> userOptional = userRepository.findById(userId);
        if (userOptional.isEmpty()) {
            return ResponseEntity.status(404).body("User not found!");
        }

        if (accountRepository.findByUserId(userId).isPresent()) {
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
    public ResponseEntity<?> getAccount(@PathVariable Long userId) {
        Optional<Account> accountOptional = accountRepository.findByUserId(userId);
        if (accountOptional.isEmpty()) {
            return ResponseEntity.status(404).body("Account not found for this user!");
        }
        return ResponseEntity.ok(accountOptional.get());
    }

    // 3. Deposit Money into Account
    @PostMapping("/deposit")
    public ResponseEntity<?> deposit(@RequestBody Map<String, Object> request) {
        String accountNumber = (String) request.get("accountNumber");
        Double amount = Double.valueOf(request.get("amount").toString());

        if (amount <= 0) {
            return ResponseEntity.badRequest().body("Deposit amount must be greater than 0!");
        }

        Optional<Account> accountOptional = accountRepository.findByAccountNumber(accountNumber);
        if (accountOptional.isEmpty()) {
            return ResponseEntity.status(404).body("Account not found!");
        }

        Account account = accountOptional.get();
        account.setBalance(account.getBalance() + amount);
        accountRepository.save(account);

        // Save transaction record
        transactionRepository.save(new Transaction(accountNumber, "DEPOSIT", amount));

        return ResponseEntity.ok("Deposit successful! New balance: " + account.getBalance());
    }

    // 4. Withdraw Money from Account
    @PostMapping("/withdraw")
    public ResponseEntity<?> withdraw(@RequestBody Map<String, Object> request) {
        String accountNumber = (String) request.get("accountNumber");
        Double amount = Double.valueOf(request.get("amount").toString());

        if (amount <= 0) {
            return ResponseEntity.badRequest().body("Withdrawal amount must be greater than 0!");
        }

        Optional<Account> accountOptional = accountRepository.findByAccountNumber(accountNumber);
        if (accountOptional.isEmpty()) {
            return ResponseEntity.status(404).body("Account not found!");
        }

        Account account = accountOptional.get();
        if (account.getBalance() < amount) {
            return ResponseEntity.badRequest().body("Insufficient balance!");
        }

        account.setBalance(account.getBalance() - amount);
        accountRepository.save(account);

        // Save transaction record
        transactionRepository.save(new Transaction(accountNumber, "WITHDRAW", amount));

        return ResponseEntity.ok("Withdrawal successful! New balance: " + account.getBalance());
    }

    // 5. Transfer Money Between Two Accounts
    @PostMapping("/transfer")
    public ResponseEntity<?> transfer(@RequestBody Map<String, Object> request) {
        String fromAccountNumber = (String) request.get("fromAccountNumber");
        String toAccountNumber = (String) request.get("toAccountNumber");
        Double amount = Double.valueOf(request.get("amount").toString());

        if (amount <= 0) {
            return ResponseEntity.badRequest().body("Transfer amount must be greater than 0!");
        }

        if (fromAccountNumber.equals(toAccountNumber)) {
            return ResponseEntity.badRequest().body("Cannot transfer money to the same account!");
        }

        Optional<Account> fromAccountOpt = accountRepository.findByAccountNumber(fromAccountNumber);
        Optional<Account> toAccountOpt = accountRepository.findByAccountNumber(toAccountNumber);

        if (fromAccountOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Sender account not found!");
        }
        if (toAccountOpt.isEmpty()) {
            return ResponseEntity.status(404).body("Receiver account not found!");
        }

        Account fromAccount = fromAccountOpt.get();
        Account toAccount = toAccountOpt.get();

        if (fromAccount.getBalance() < amount) {
            return ResponseEntity.badRequest().body("Insufficient balance!");
        }

        fromAccount.setBalance(fromAccount.getBalance() - amount);
        toAccount.setBalance(toAccount.getBalance() + amount);

        accountRepository.save(fromAccount);
        accountRepository.save(toAccount);

        // Save transaction records for both sender and receiver
        transactionRepository.save(new Transaction(fromAccountNumber, "TRANSFER_SENT", amount));
        transactionRepository.save(new Transaction(toAccountNumber, "TRANSFER_RECEIVED", amount));

        return ResponseEntity.ok("Transfer successful! New sender balance: " + fromAccount.getBalance());
    }

    // 6. Get Transaction History for an Account
    @GetMapping("/{accountNumber}/transactions")
    public ResponseEntity<?> getTransactions(@PathVariable String accountNumber) {
        Optional<Account> accountOptional = accountRepository.findByAccountNumber(accountNumber);
        if (accountOptional.isEmpty()) {
            return ResponseEntity.status(404).body("Account not found!");
        }

        List<Transaction> transactions = transactionRepository.findByAccountNumberOrderByTimestampDesc(accountNumber);
        return ResponseEntity.ok(transactions);
    }
}