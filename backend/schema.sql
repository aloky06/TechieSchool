CREATE TABLE IF NOT EXISTS schools (
    school_id BIGSERIAL PRIMARY KEY,
    school_name TEXT NOT NULL,
    school_code TEXT NOT NULL UNIQUE,
    qr_code_url TEXT,
    commission_percent NUMERIC(5, 2) NOT NULL DEFAULT 60.00
        CHECK (commission_percent >= 0 AND commission_percent <= 100),
    platform_fee_percent NUMERIC(5, 2) NOT NULL DEFAULT 5.00
        CHECK (platform_fee_percent >= 0 AND platform_fee_percent <= 100),
    linked_bank_account_id TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS publishers (
    publisher_id BIGSERIAL PRIMARY KEY,
    publisher_name TEXT NOT NULL,
    contact_email TEXT,
    contact_phone TEXT,
    delhivery_pickup_name TEXT,
    pickup_address TEXT,
    platform_fee_percent NUMERIC(5, 2) NOT NULL DEFAULT 5.00
        CHECK (platform_fee_percent >= 0 AND platform_fee_percent <= 100),
    is_inhouse BOOLEAN NOT NULL DEFAULT FALSE,
    linked_bank_account_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    user_id BIGSERIAL PRIMARY KEY,
    phone TEXT NOT NULL UNIQUE,
    login_id TEXT,
    password_hash TEXT,
    role TEXT NOT NULL
        CHECK (role IN ('PARENT', 'VENDOR', 'SCHOOL_ADMIN', 'SUPER_ADMIN')),
    linked_entity_id BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS login_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;

CREATE TABLE IF NOT EXISTS otp_verifications (
    id BIGSERIAL PRIMARY KEY,
    phone TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS school_classes (
    class_id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools (school_id) ON DELETE CASCADE,
    class_name TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    enrolled_students INTEGER NOT NULL DEFAULT 0 CHECK (enrolled_students >= 0),
    UNIQUE (school_id, class_name, academic_year)
);

CREATE TABLE IF NOT EXISTS students (
    student_id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools (school_id) ON DELETE CASCADE,
    class_name TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    student_name TEXT NOT NULL,
    parent_phone TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (school_id, class_name, academic_year, student_name, parent_phone),
    FOREIGN KEY (school_id, class_name, academic_year)
        REFERENCES school_classes (school_id, class_name, academic_year) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS book_sets (
    set_id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools (school_id) ON DELETE RESTRICT,
    publisher_id BIGINT NOT NULL REFERENCES publishers (publisher_id) ON DELETE RESTRICT,
    class_name TEXT NOT NULL,
    set_title TEXT NOT NULL,
    price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    available_stock INTEGER NOT NULL DEFAULT 0 CHECK (available_stock >= 0),
    academic_year TEXT NOT NULL,
    UNIQUE (school_id, publisher_id, class_name, academic_year)
);

CREATE TABLE IF NOT EXISTS orders (
    order_id BIGSERIAL PRIMARY KEY,
    order_number TEXT NOT NULL UNIQUE,
    school_id BIGINT NOT NULL REFERENCES schools (school_id) ON DELETE RESTRICT,
    set_id BIGINT NOT NULL REFERENCES book_sets (set_id) ON DELETE RESTRICT,
    student_id BIGINT REFERENCES students (student_id) ON DELETE RESTRICT,
    publisher_id BIGINT NOT NULL REFERENCES publishers (publisher_id) ON DELETE RESTRICT,
    student_name TEXT NOT NULL,
    parent_phone TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    pincode TEXT NOT NULL,
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    payment_mode TEXT NOT NULL
        CHECK (payment_mode IN ('ONLINE', 'COD')),
    payment_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (payment_status IN ('PENDING', 'PAID', 'FAILED', 'REFUNDED', 'COD_PENDING')),
    delivery_status TEXT NOT NULL DEFAULT 'PROCESSING'
        CHECK (delivery_status IN ('PROCESSING', 'PACKED', 'READY_TO_SERVE', 'SHIPPED', 'DELIVERED', 'CANCELLED')),
    delhivery_waybill TEXT,
    gateway_order_id TEXT,
    gateway_payment_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS student_id BIGINT REFERENCES students (student_id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS payment_settlements (
    settlement_id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL UNIQUE REFERENCES orders (order_id) ON DELETE RESTRICT,
    school_gross_amount NUMERIC(12, 2) NOT NULL CHECK (school_gross_amount >= 0),
    school_platform_fee NUMERIC(12, 2) NOT NULL CHECK (school_platform_fee >= 0),
    school_net_payout NUMERIC(12, 2) NOT NULL CHECK (school_net_payout >= 0),
    publisher_gross_amount NUMERIC(12, 2) NOT NULL CHECK (publisher_gross_amount >= 0),
    publisher_platform_fee NUMERIC(12, 2) NOT NULL CHECK (publisher_platform_fee >= 0),
    publisher_net_payout NUMERIC(12, 2) NOT NULL CHECK (publisher_net_payout >= 0),
    total_platform_revenue NUMERIC(12, 2) NOT NULL CHECK (total_platform_revenue >= 0),
    settlement_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (settlement_status IN ('AWAITING_PAYMENT', 'PENDING', 'PROCESSING', 'SETTLED', 'FAILED')),
    settled_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS payment_settlement_transfers (
    transfer_id BIGSERIAL PRIMARY KEY,
    settlement_id BIGINT NOT NULL REFERENCES payment_settlements (settlement_id) ON DELETE CASCADE,
    beneficiary TEXT NOT NULL CHECK (beneficiary IN ('SCHOOL', 'PUBLISHER')),
    linked_bank_account_id TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    gateway_transfer_id TEXT UNIQUE,
    transfer_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (transfer_status IN ('PENDING', 'PROCESSING', 'SETTLED', 'FAILED')),
    settled_at TIMESTAMPTZ,
    UNIQUE (settlement_id, beneficiary)
);

CREATE INDEX IF NOT EXISTS idx_otp_verifications_phone_created
    ON otp_verifications (phone, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_login_id_lower
    ON users (LOWER(login_id))
    WHERE login_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_book_sets_school_class
    ON book_sets (school_id, class_name, academic_year);
CREATE INDEX IF NOT EXISTS idx_school_classes_school
    ON school_classes (school_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_orders_school_created
    ON orders (school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_students_parent_school_class
    ON students (parent_phone, school_id, class_name, academic_year);
CREATE INDEX IF NOT EXISTS idx_orders_student_id
    ON orders (student_id);
CREATE INDEX IF NOT EXISTS idx_orders_publisher_status
    ON orders (publisher_id, delivery_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_parent_phone
    ON orders (parent_phone);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_gateway_order_id
    ON orders (gateway_order_id)
    WHERE gateway_order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_delhivery_waybill
    ON orders (delhivery_waybill)
    WHERE delhivery_waybill IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_settlements_status
    ON payment_settlements (settlement_status);
CREATE INDEX IF NOT EXISTS idx_settlement_transfers_status
    ON payment_settlement_transfers (transfer_status);
