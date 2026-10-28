export const up = (pgm) => {
  pgm.createTable("account_transactions", {
    id: {
      type: "bigserial",
      primaryKey: true,
    },

    account_id: {
      type: "bigint",
      notNull: true,
      references: "accounts",
      onDelete: "RESTRICT",
    },

    type: {
      type: "varchar(20)",
      notNull: true,
    },

    amount: {
      type: "numeric(19,2)",
      notNull: true,
    },

    description: {
      type: "varchar(255)",
    },

    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("CURRENT_TIMESTAMP"),
    },
  });

  pgm.addConstraint(
    "account_transactions",
    "account_transactions_type_valid",
    {
      check: "type IN ('deposit', 'withdrawal', 'transfer')",
    }
  );

  pgm.addConstraint(
    "account_transactions",
    "account_transactions_amount_positive",
    {
      check: "amount > 0",
    }
  );
};

export const down = (pgm) => {
  pgm.dropTable("account_transactions");
};
