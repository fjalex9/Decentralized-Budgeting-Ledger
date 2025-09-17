(define-constant ERR-NOT-OWNER u100)
(define-constant ERR-INVALID-VAULT-ID u101)
(define-constant ERR-INVALID-AMOUNT u102)
(define-constant ERR-INVALID-CATEGORY u103)
(define-constant ERR-INVALID-NOTES u104)
(define-constant ERR-INVALID-MONTH u105)
(define-constant ERR-INVALID-YEAR u106)
(define-constant ERR-VAULT-ALREADY-EXISTS u107)
(define-constant ERR-INVALID-BUDGET-LIMIT u108)
(define-constant ERR-CATEGORY-NOT-SET u109)
(define-constant ERR-OVERSPEND u110)
(define-constant ERR-MAX-VAULTS-EXCEEDED u111)

(define-data-var next-vault-id uint u0)
(define-data-var max-vaults uint u500)

(define-map vaults
  uint
  {
    owner: principal,
    created-at: uint,
    active: bool
  }
)

(define-map vault-budgets
  {vault-id: uint, category: uint}
  {
    monthly-limit: uint,
    current-spent: uint,
    reset-month: uint,
    reset-year: uint
  }
)

(define-map vault-expenses
  {vault-id: uint, expense-id: uint}
  {
    amount: uint,
    category: uint,
    notes: (string-ascii 256),
    timestamp: uint
  }
)

(define-map vault-expense-count
  uint
  uint
)

(define-read-only (get-vault (id uint))
  (map-get? vaults id)
)

(define-read-only (get-budget (vault-id uint) (category uint))
  (map-get? vault-budgets {vault-id: vault-id, category: category})
)

(define-read-only (get-expense (vault-id uint) (expense-id uint))
  (map-get? vault-expenses {vault-id: vault-id, expense-id: expense-id})
)

(define-read-only (get-expense-count (vault-id uint))
  (default-to u0 (map-get? vault-expense-count vault-id))
)

(define-private (validate-owner (vault (optional {owner: principal, created-at: uint, active: bool})) (caller principal))
  (match vault
    v (asserts! (is-eq (get owner v) caller) (err ERR-NOT-OWNER))
    (err ERR-INVALID-VAULT-ID)
  )
)

(define-private (validate-amount (amt uint))
  (asserts! (> amt u0) (err ERR-INVALID-AMOUNT))
)

(define-private (validate-category (cat uint))
  (asserts! (or (is-eq cat u1) (is-eq cat u2) (is-eq cat u3) (is-eq cat u4)) (err ERR-INVALID-CATEGORY))
)

(define-private (validate-notes (notes (string-ascii 256)))
  (asserts! (<= (len notes) u256) (err ERR-INVALID-NOTES))
)

(define-private (validate-month (m uint))
  (asserts! (and (>= m u1) (<= m u12)) (err ERR-INVALID-MONTH))
)

(define-private (validate-year (y uint))
  (asserts! (>= y u2020) (err ERR-INVALID-YEAR))
)

(define-private (validate-budget-limit (limit uint))
  (asserts! (> limit u0) (err ERR-INVALID-BUDGET-LIMIT))
)

(define-private (check-over-spend (vault-id uint) (category uint) (amount uint))
  (let ((budget-opt (map-get? vault-budgets {vault-id: vault-id, category: category})))
    (match budget-opt
      b (let ((current (get current-spent b)) (limit (get monthly-limit b)))
          (asserts! (<= (+ current amount) limit) (err ERR-OVERSPEND))
          (ok true)
        )
      (ok true)
    )
  )
)

(define-public (init-vault)
  (let ((next-id (var-get next-vault-id)) (max-v (var-get max-vaults)))
    (asserts! (< next-id max-v) (err ERR-MAX-VAULTS-EXCEEDED))
    (asserts! (is-none (map-get? vaults {owner: tx-sender})) (err ERR-VAULT-ALREADY-EXISTS))
    (map-set vaults next-id
      {
        owner: tx-sender,
        created-at: block-height,
        active: true
      }
    )
    (var-set next-vault-id (+ next-id u1))
    (ok next-id)
  )
)

(define-public (add-expense (vault-id uint) (amount uint) (category uint) (notes (string-ascii 256)))
  (let ((vault-opt (map-get? vaults vault-id)))
    (try! (validate-owner vault-opt tx-sender))
    (try! (validate-amount amount))
    (try! (validate-category category))
    (try! (validate-notes notes))
    (try! (check-over-spend vault-id category amount))
    (let ((count-opt (map-get? vault-expense-count vault-id))
          (count (default-to u0 count-opt))
          (new-count (+ count u1)))
      (map-set vault-expenses {vault-id: vault-id, expense-id: count}
        {
          amount: amount,
          category: category,
          notes: notes,
          timestamp: block-height
        }
      )
      (map-set vault-expense-count vault-id new-count)
      (map-set vault-budgets {vault-id: vault-id, category: category}
        (merge
          (default-to
            {monthly-limit: u0, current-spent: u0, reset-month: u0, reset-year: u0}
            (map-get? vault-budgets {vault-id: vault-id, category: category})
          )
          {current-spent: (+ (get current-spent
            (default-to
              {monthly-limit: u0, current-spent: u0, reset-month: u0, reset-year: u0}
              (map-get? vault-budgets {vault-id: vault-id, category: category})
            )
          ) amount)}
        )
      )
      (ok new-count)
    )
  )
)

(define-public (set-budget (vault-id uint) (category uint) (monthly-limit uint))
  (let ((vault-opt (map-get? vaults vault-id)))
    (try! (validate-owner vault-opt tx-sender))
    (try! (validate-category category))
    (try! (validate-budget-limit monthly-limit))
    (let ((current-budget (default-to
          {monthly-limit: u0, current-spent: u0, reset-month: u0, reset-year: u0}
          (map-get? vault-budgets {vault-id: vault-id, category: category})
        )))
      (map-set vault-budgets {vault-id: vault-id, category: category}
        {
          monthly-limit: monthly-limit,
          current-spent: (get current-spent current-budget),
          reset-month: (get reset-month current-budget),
          reset-year: (get reset-year current-budget)
        }
      )
      (ok true)
    )
  )
)

(define-read-only (get-monthly-summary (vault-id uint) (month uint) (year uint))
  (begin
    (try! (validate-month month))
    (try! (validate-year year))
    (let ((expenses (fold get-category-expenses
          (list u1 u2 u3 u4)
          {
            total-spent: u0,
            categories: {
              u1: u0, u2: u0, u3: u0, u4: u0
            },
            remaining: u0
          }
        )))
      (ok {
        total-spent: (get total-spent expenses),
        categories: (get categories expenses),
        remaining: (get remaining expenses)
      })
    )
  )
)

(define-private (get-category-expenses (cat uint) (acc {
  total-spent: uint,
  categories: {u1: uint, u2: uint, u3: uint, u4: uint},
  remaining: uint
}))
  (let ((count (get-expense-count vault-id)))
    (fold
      (lambda (eid prev)
        (let ((exp-opt (get-expense vault-id eid)))
          (match exp-opt
            e (if (is-eq (get category e) cat)
                  {
                    total-spent: (+ (get total-spent prev) (get amount e)),
                    categories: (merge (get categories prev) {cat: (+ (get cat (get categories prev)) (get amount e))} ),
                    remaining: (get remaining prev)
                  }
                  prev
                )
            prev
          )
        )
      )
      (range u0 count)
      acc
    )
  )
)

(define-public (deactivate-vault (vault-id uint))
  (let ((vault-opt (map-get? vaults vault-id)))
    (try! (validate-owner vault-opt tx-sender))
    (map-set vaults vault-id
      (merge (unwrap! vault-opt (err ERR-INVALID-VAULT-ID)) {active: false})
    )
    (ok true)
  )
)

(define-read-only (is-vault-active (id uint))
  (match (map-get? vaults id)
    v (get active v)
    false
  )
)