package securebank.security;

import com.auth0.jwt.interfaces.DecodedJWT;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    @Autowired
    private JwtUtil jwtUtil;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain)
            throws ServletException, IOException {

        String path = request.getRequestURI();

        boolean isProtected = path.startsWith("/api/accounts")
                || path.equals("/api/users/change-password")
                || path.equals("/api/users/set-pin")
                || path.equals("/api/users/me");

        if (!isProtected || "OPTIONS".equalsIgnoreCase(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String authHeader = request.getHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.getWriter().write("Missing or invalid Authorization token! Please log in.");
            return;
        }

        String token = authHeader.substring(7);
        DecodedJWT decoded = jwtUtil.verifyToken(token);

        if (decoded == null) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.getWriter().write("Invalid or expired token! Please log in again.");
            return;
        }

        request.setAttribute("userId", decoded.getClaim("userId").asLong());
        request.setAttribute("userEmail", decoded.getSubject());

        filterChain.doFilter(request, response);
    }
}