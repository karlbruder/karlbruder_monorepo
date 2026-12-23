# Configure tournament registration products

**Created**: 2026-11-14
**Last updated**: 2026-12-23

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

## Existing tournaments

The [discipline revision](../tournament-model.md#migration-boundary) requires manual setup for existing events. The previous one-time correction of the offering capacity flag alone cannot restore discipline entries.

1. Before applying the revision, record the discipline, capacity, offering classifications and confirmed and waitlisted counts. Pause registration and staff changes until verification is complete.
2. Have the database administrator configure Monomachia longsword with 60 places. Create the shared bracket settings and the discipline’s match rules. Enable opponent club avoidance before the first draw. Verify the [event rules](../../specs/tournaments/events/monomachia-2027.md) and the [model map](../tournament-model.md#current-model). Link each competitive offering to longsword with a selection limit of one. Keep the Royalty Pass exempt with no choices and a limit of zero. Verify offerings by ID.
3. Reconstruct the competitive discipline entries from the current registrations and their status. Keep confirmed and waitlisted places distinct. Pending registrations reserve nothing. Cancelled registrations occupy no seats. Exempt registrations have no entries.
4. Compare the staff summary and payment totals with the earlier counts. Check a sample of eligible and ineligible registrations in the roster selector. Resume writes after verification.

Staff select who attended separately. Do not populate the competition roster from seat counts.
