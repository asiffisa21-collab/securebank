package securebank.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import securebank.model.Account;
import securebank.model.User;
import securebank.repository.AccountRepository;
import securebank.repository.UserRepository;
import securebank.security.AdminConfig;
import securebank.security.JwtUtil;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/users")
public class UserController {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private AdminConfig adminConfig;

    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    // 1. Signup API
    @PostMapping("/signup")
    public ResponseEntity<?> signup(@RequestBody User user) {
        if (user.getFullName() == null || user.getFullName().trim().isEmpty()) {
            return ResponseEntity.badRequest().body("Full name is required!");
        }
        if (user.getEmail() == null || user.getEmail().trim().isEmpty()) {
            return ResponseEntity.badRequest().body("Email is required!");
        }
        if (user.getPassword() == null || user.getPassword().length() < 6) {
            return ResponseEntity.badRequest().body("Password must be at least 6 characters long!");
        }
        Optional<User> existingUser = userRepository.findByEmail(user.getEmail().trim());
        if (existingUser.isPresent()) {
            return ResponseEntity.badRequest().body("Email is already registered!");
        }
        user.setEmail(user.getEmail().trim());
        user.setFullName(user.getFullName().trim());
        user.setPassword(passwordEncoder.encode(user.getPassword()));
        User savedUser = userRepository.save(user);
        return ResponseEntity.ok(savedUser);
    }

    // 2. Login API
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody User loginRequest) {
        if (loginRequest.getEmail() == null || loginRequest.getPassword() == null) {
            return ResponseEntity.badRequest().body("Email and password are required!");
        }

        Optional<User> userOptional = userRepository.findByEmail(loginRequest.getEmail().trim());
        if (userOptional.isEmpty()) {
            return ResponseEntity.status(401).body("User not found! Please sign up first.");
        }

        User user = userOptional.get();

        if (!passwordEncoder.matches(loginRequest.getPassword(), user.getPassword())) {
            return ResponseEntity.status(401).body("Invalid password!");
        }

        String token = jwtUtil.generateToken(user.getId(), user.getEmail());

        Map<String, Object> response = new HashMap<>();
        response.put("id", user.getId());
        response.put("fullName", user.getFullName());
        response.put("email", user.getEmail());
        response.put("token", token);
        response.put("hasPin", user.getTransactionPin() != null && !user.getTransactionPin().isEmpty());
        response.put("isAdmin", adminConfig.isAdmin(user.getEmail()));

        return ResponseEntity.ok(response);
    }

    // 3. Current Authenticated User Info (keeps hasPin & isAdmin fresh on refresh)
    @GetMapping("/me")
    public ResponseEntity<?> getCurrentUser(HttpServletRequest httpRequest) {
        String authenticatedEmail = (String) httpRequest.getAttribute("userEmail");
        if (authenticatedEmail == null) {
            return ResponseEntity.status(401).body("Unauthorized!");
        }

        Optional<User> userOptional = userRepository.findByEmail(authenticatedEmail);
        if (userOptional.isEmpty()) {
            return ResponseEntity.status(404).body("User not found!");
        }

        User user = userOptional.get();
        Map<String, Object> response = new HashMap<>();
        response.put("id", user.getId());
        response.put("fullName", user.getFullName());
        response.put("email", user.getEmail());
        response.put("hasPin", user.getTransactionPin() != null && !user.getTransactionPin().isEmpty());
        response.put("isAdmin", adminConfig.isAdmin(user.getEmail()));

        return ResponseEntity.ok(response);
    }

    // 4. Set or Change 4-Digit Transaction PIN (requires account password)
    @PostMapping("/set-pin")
    public ResponseEntity<?> setTransactionPin(@RequestBody Map<String, String> request,
                                               HttpServletRequest httpRequest) {
        String authenticatedEmail = (String) httpRequest.getAttribute("userEmail");
        if (authenticatedEmail == null || authenticatedEmail.trim().isEmpty()) {
            return ResponseEntity.status(401).body("Unauthorized! Please log in again.");
        }

        String accountPassword = request.get("accountPassword");
        String pin = request.get("pin") != null ? request.get("pin").trim() : "";

        if (accountPassword == null || accountPassword.isEmpty()) {
            return ResponseEntity.badRequest().body("Account password is required to set or change PIN!");
        }
        if (!pin.matches("\\d{4}")) {
            return ResponseEntity.badRequest().body("Transaction PIN must be exactly 4 digits (0-9)!");
        }

        Optional<User> userOptional = userRepository.findByEmail(authenticatedEmail);
        if (userOptional.isEmpty()) {
            return ResponseEntity.status(404).body("User not found!");
        }

        User user = userOptional.get();
        if (!passwordEncoder.matches(accountPassword, user.getPassword())) {
            return ResponseEntity.status(401).body("Account password is incorrect!");
        }

        user.setTransactionPin(passwordEncoder.encode(pin));
        userRepository.save(user);

        return ResponseEntity.ok("4-digit Transaction PIN saved securely!");
    }

    // 5. Change Password API (Strict JWT Ownership Check)
    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String, String> request,
                                            HttpServletRequest httpRequest) {
        String authenticatedEmail = (String) httpRequest.getAttribute("userEmail");
        if (authenticatedEmail == null || authenticatedEmail.trim().isEmpty()) {
            return ResponseEntity.status(401).body("Unauthorized! Please log in again.");
        }

        String currentPassword = request.get("currentPassword");
        String newPassword = request.get("newPassword");

        if (currentPassword == null || currentPassword.isEmpty()) {
            return ResponseEntity.badRequest().body("Current password is required!");
        }
        if (newPassword == null || newPassword.length() < 6) {
            return ResponseEntity.badRequest().body("New password must be at least 6 characters long!");
        }

        Optional<User> userOptional = userRepository.findByEmail(authenticatedEmail);
        if (userOptional.isEmpty()) {
            return ResponseEntity.status(404).body("User not found!");
        }

        User user = userOptional.get();

        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            return ResponseEntity.status(401).body("Current password is incorrect!");
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        return ResponseEntity.ok("Password updated successfully!");
    }

    // 6. Forgot Password API (Email + Account Number verification)
    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> request) {
        String email = request.get("email");
        String accountNumber = request.get("accountNumber");
        String newPassword = request.get("newPassword");

        if (email == null || email.trim().isEmpty()) {
            return ResponseEntity.badRequest().body("Email is required!");
        }
        if (accountNumber == null || accountNumber.trim().isEmpty()) {
            return ResponseEntity.badRequest().body("Account number is required!");
        }
        if (newPassword == null || newPassword.length() < 6) {
            return ResponseEntity.badRequest().body("New password must be at least 6 characters long!");
        }

        Optional<User> userOptional = userRepository.findByEmail(email.trim());
        if (userOptional.isEmpty()) {
            return ResponseEntity.status(401).body("Invalid email or account number!");
        }

        User user = userOptional.get();
        Optional<Account> accountOptional = accountRepository.findByUserId(user.getId());

        if (accountOptional.isEmpty() ||
                !accountOptional.get().getAccountNumber().equalsIgnoreCase(accountNumber.trim())) {
            return ResponseEntity.status(401).body("Invalid email or account number!");
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        return ResponseEntity.ok("Password reset successfully! You can now log in.");
    }
}