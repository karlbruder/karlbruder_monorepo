# Configure tournament registration products

**Created**: 2026-11-14
**Last updated**: 2026-12-11

Guild staff configure registration products in the application. Confirm the
name, description, BRL price, and included benefits with the tournament organizer
before opening registration. Event values remain configuration inputs.

1. Sign in as an admin and open **Administração → Torneios**. Create a tournament
   or open an existing one.
2. Under **Produtos de inscrição**, select existing products to reuse or add new
   products with their names, descriptions, prices, and whether they occupy a competitor seat. During creation, save the
   tournament to create its new products and associations together. For an existing
   tournament, choose **Adicionar produto** and save the selection.
3. Review each listed offering. Check its description, current price, and active
   status before opening registration. A product without an active price cannot
   be selected for a new registration. Once registration is open, check the
   participant page for the intended options and prices without submitting a registration.
4. To edit details, change a price, or deactivate a product, choose the relevant
   action. Review every linked tournament shown on the confirmation screen.
   Confirm only when the effect on all of them is intended. Deactivation removes
   the option from new registrations in every linked tournament.

Staff can also manage products outside a tournament in **Administração → Produtos**.
Search by name or description, or create a product with its initial BRL price.
Use **Editar detalhes** to change its name and description. Use **Alterar preço** to set
a new price. Each edit, price change, deactivation, and reactivation opens a review of
the known uses. Confirm
only when the effect on every listed tournament is intended. Reactivate an inactive
product before editing or repricing it. Reactivation offers it again at its current price.
**Histórico de preços** lists earlier price records for reference.

An offering’s seat classification can be changed only before its first purchase. Create a new product for a different classification in that tournament after that.

A changed amount creates a new price record. Existing registrations retain the
product name, description, and amount captured when they were created. Do not
edit historical price records or order items to change an offering. Reusing a
product links the same product to another tournament, so future changes affect
all linked tournaments. See [catalog rules](../../specs/tournaments/catalog.md#rules)
and [registration rules](../../specs/tournaments/registration.md#rules).

## One-time capacity reconciliation

The migration gives every existing tournament offering `consumes_capacity = true`.
This preserves the occupied-seat counts in place before deployment. The normal
interface cannot change an offering after its first purchase.

Identify the existing Royalty Pass using its tournament ID and product ID. Verify
the offering ID with the organizer. Do not select it by name alone. Pause
registration creation, payment review, waitlist confirmation, cancellation, and
tournament capacity edits during reconciliation. Apply the migration using the
[migration guide](../database-migrations.md).

In a privileged SQL session, replace `:tournament_id` and `:product_id` with the
verified IDs. Review the offering ID and confirmed registrations before changing
anything. Each confirmed registration will release one competitor seat.

```sql
SELECT tp.id AS offering_id, t.id AS tournament_id, t.name,
       tp.product_id, tp.consumes_capacity, COUNT(r.id) AS seats_to_release
FROM public.tournament_products AS tp
JOIN public.tournaments AS t ON t.id = tp.tournament_id
LEFT JOIN public.tournament_registrations AS r
  ON r.tournament_id = tp.tournament_id
 AND r.tournament_product_id = tp.id
 AND r.registration_status = 'confirmed'
WHERE tp.tournament_id = :tournament_id AND tp.product_id = :product_id
GROUP BY tp.id, t.id, t.name;
```

After verifying the result, replace `:offering_id` with its offering ID. Run the
update in a transaction. Inspect the returned row before committing. Roll back if
it is not the expected offering. This is a one-time correction of legacy data.

```sql
BEGIN;
UPDATE public.tournament_products
SET consumes_capacity = false
WHERE id = :offering_id AND tournament_id = :tournament_id
  AND product_id = :product_id AND consumes_capacity = true
RETURNING id, tournament_id, product_id, consumes_capacity;
-- Inspect the returned row, then issue COMMIT or ROLLBACK.
```

Recheck occupied and available seats in the staff summary. Compare the reduction
with the confirmed count above. Waitlisted registrations remain on the waitlist
until staff selects them. Resume writes after verification. Other tournaments
using the same product are unaffected.
