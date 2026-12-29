package securebank.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class AdminConfig {

    @Value("${ADMIN_EMAIL:fisa@gmail.com}")
    private String adminEmail;

    public boolean isAdmin(String email) {
        return email != null
                && adminEmail != null
                && email.trim().equalsIgnoreCase(adminEmail.trim());
    }
}