package securebank.security;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.auth0.jwt.exceptions.JWTVerificationException;
import com.auth0.jwt.interfaces.DecodedJWT;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Date;

@Component
public class JwtUtil {

    // Secret key (baad mein live deployment par environment variable se bhi override ho sakti hai)
    @Value("${jwt.secret:SecureBankSuperSecretKeyForJwtTokenSecurity2026!}")
    private String secretKey;

    // Token 24 hours (1 din) tak valid rahega
    private static final long EXPIRATION_TIME = 1000L * 60 * 60 * 24;

    private Algorithm getAlgorithm() {
        return Algorithm.HMAC256(secretKey);
    }

    // 1. Login hone par naya JWT Token generate karna
    public String generateToken(Long userId, String email) {
        return JWT.create()
                .withSubject(email)
                .withClaim("userId", userId)
                .withIssuedAt(new Date())
                .withExpiresAt(new Date(System.currentTimeMillis() + EXPIRATION_TIME))
                .sign(getAlgorithm());
    }

    // 2. Token valid hai ya fake/expired hai, verify karna
    public DecodedJWT verifyToken(String token) {
        try {
            return JWT.require(getAlgorithm())
                    .build()
                    .verify(token);
        } catch (JWTVerificationException e) {
            return null;
        }
    }

    // 3. Valid token ke andar se user ka Email nikalna
    public String extractEmail(String token) {
        DecodedJWT decoded = verifyToken(token);
        return decoded != null ? decoded.getSubject() : null;
    }

    // 4. Valid token ke andar se user ki ID nikalna
    public Long extractUserId(String token) {
        DecodedJWT decoded = verifyToken(token);
        return decoded != null ? decoded.getClaim("userId").asLong() : null;
    }
}
