package huce.fit.ezticket_backend.repository;

import huce.fit.ezticket_backend.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    // One database snapshot supplies the current role and permissions for each access token.
    @Query(value = """
            WITH active_role AS (
                SELECT ur.role_code FROM users u
                JOIN user_roles ur ON ur.user_id = u.id
                WHERE u.email = :email AND u.status = 'ACTIVE'
            )
            SELECT 'ROLE_' || role_code FROM active_role
            UNION ALL
            SELECT rp.permission_code FROM role_permissions rp
            JOIN active_role ar ON ar.role_code = rp.role_code
            """, nativeQuery = true)
    List<String> findActiveAuthorities(@Param("email") String email);

    boolean existsByEmail(String email);
}