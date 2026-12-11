-- Each EzTicket account has one role. Clients continue to receive USER or ADMIN.
CREATE TABLE roles (
    code VARCHAR(20) PRIMARY KEY CHECK (code IN ('USER', 'ADMIN'))
);

CREATE TABLE permissions (
    code VARCHAR(64) PRIMARY KEY CHECK (code ~ '^[a-z]+([.][a-z]+)+$')
);

CREATE TABLE user_roles (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    role_code VARCHAR(20) NOT NULL REFERENCES roles(code)
);

CREATE TABLE role_permissions (
    role_code VARCHAR(20) NOT NULL REFERENCES roles(code),
    permission_code VARCHAR(64) NOT NULL REFERENCES permissions(code),
    PRIMARY KEY (role_code, permission_code)
);

INSERT INTO roles (code) VALUES ('USER'), ('ADMIN');
INSERT INTO permissions (code) VALUES
    ('booking.hold'),
    ('category.create'),
    ('category.delete'),
    ('category.update'),
    ('dashboard.read'),
    ('event.banner.upload'),
    ('event.create'),
    ('event.delete'),
    ('event.read.all'),
    ('event.update'),
    ('order.cancel.all'),
    ('order.cancel.own'),
    ('order.expire'),
    ('order.read.all'),
    ('order.read.own'),
    ('order.resend'),
    ('order.summary'),
    ('payment.checkout.own'),
    ('payment.mock.all'),
    ('profile.password'),
    ('profile.read'),
    ('profile.update'),
    ('settings.read'),
    ('showing.create'),
    ('showing.delete'),
    ('showing.read.all'),
    ('showing.update'),
    ('stats.read'),
    ('ticket.checkin'),
    ('ticket.read.all'),
    ('ticket.read.own'),
    ('ticket.verify'),
    ('tier.create'),
    ('tier.delete'),
    ('tier.update'),
    ('user.read'),
    ('user.status.update');

INSERT INTO role_permissions (role_code, permission_code)
SELECT 'ADMIN', code FROM permissions;
INSERT INTO role_permissions (role_code, permission_code) VALUES
    ('USER', 'profile.read'),
    ('USER', 'profile.update'),
    ('USER', 'profile.password'),
    ('USER', 'booking.hold'),
    ('USER', 'ticket.read.own'),
    ('USER', 'order.read.own'),
    ('USER', 'order.cancel.own'),
    ('USER', 'payment.checkout.own');

INSERT INTO user_roles (user_id, role_code) SELECT id, role FROM users;
ALTER TABLE users DROP COLUMN role;

-- Capture the database actor for role changes performed through migrations.
CREATE TABLE rbac_audit (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    changed_by TEXT NOT NULL DEFAULT SESSION_USER,
    relation_name TEXT NOT NULL,
    operation TEXT NOT NULL,
    old_assignment JSONB,
    new_assignment JSONB
);

CREATE FUNCTION audit_rbac_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO rbac_audit (relation_name, operation, old_assignment, new_assignment)
    VALUES (TG_TABLE_NAME, TG_OP, to_jsonb(OLD), to_jsonb(NEW));
    RETURN NULL;
END;
$$;

CREATE TRIGGER audit_role_permissions AFTER INSERT OR UPDATE OR DELETE ON role_permissions
FOR EACH ROW EXECUTE FUNCTION audit_rbac_assignment();

CREATE TRIGGER audit_user_roles AFTER INSERT OR UPDATE OR DELETE ON user_roles
FOR EACH ROW EXECUTE FUNCTION audit_rbac_assignment();
