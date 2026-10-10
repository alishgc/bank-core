
export const up = (pgm) => {
  pgm.createTable("accounts", {
    id: {
      type: "bigserial",
      primaryKey: true,
    },

    user_id: {
      type: "bigint",
      notNull: true,
      references: "users",
      onDelete: "RESTRICT",
    },

    account_number: {
      type: "varchar(20)",
      notNull: true,
      unique: true,
    },

    currency: {
      type: "varchar(3)",
      notNull: true,
      default: "NPR",
    },

    balance: {
      type: "numeric(19,2)",
      notNull: true,
      default: 0,
    },

    status: {
      type: "varchar(10)",
      notNull: true,
      default: "active",
    },

    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("CURRENT_TIMESTAMP"),
    },

    updated_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("CURRENT_TIMESTAMP"),
    },
  });

  pgm.addConstraint("accounts", "accounts_balance_nonnegative", {
    check: "balance >= 0",
  });

  pgm.addConstraint("accounts", "accounts_status_valid", {
    check: "status IN ('active', 'frozen', 'closed')",
  });
};

export const down = (pgm) => {
  pgm.dropTable("accounts");
};
