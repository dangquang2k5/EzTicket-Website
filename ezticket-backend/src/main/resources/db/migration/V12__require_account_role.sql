-- Hibernate inserts the account and its role in the same transaction.
-- Change the role of an existing account by updating user_roles.role_code.
ALTER TABLE users ADD CONSTRAINT fk_users_required_role
    FOREIGN KEY (id) REFERENCES user_roles(user_id)
    DEFERRABLE INITIALLY DEFERRED;
