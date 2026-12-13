package huce.fit.ezticket_backend.security;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

public final class Permissions {

    private Permissions() {}

    public static void require(Authentication authentication, String permission) {
        if (!has(authentication, permission)) {
            throw new AccessDeniedException("Missing permission: " + permission);
        }
    }

    public static boolean has(Authentication authentication, String permission) {
        return authentication != null && authentication.getAuthorities()
                .contains(new SimpleGrantedAuthority(permission));
    }
}
