"""Allow multiple receipts and retain registration upgrades.

Revision ID: 20261202_0001
Revises: 20261201_0001
Create Date: 2026-12-02 00:00:00+00:00
"""
from alembic import op
import sqlalchemy as sa

revision = "20261202_0001"
down_revision = "20261201_0001"
branch_labels = None
depends_on = None


def common_columns():
    return [sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())]


def fk(name, table, *, nullable=False):
    return sa.Column(name, sa.Integer(), sa.ForeignKey(f"public.{table}.id", ondelete="RESTRICT"), nullable=nullable)



def upgrade() -> None:
    op.drop_constraint("uq_payments_order_id", "payments", schema="public", type_="unique")
    op.create_table("registration_upgrade_requests", *common_columns(),
        fk("registration_id", "tournament_registrations"), sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("source_version", sa.Integer(), nullable=False), fk("source_offering_id", "tournament_products"),
        fk("target_offering_id", "tournament_products"), fk("price_id", "prices"),
        sa.Column("quoted_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("product_name", sa.String(255), nullable=False), sa.Column("product_description", sa.Text(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.CheckConstraint("status IN ('pending', 'completed')", name="ck_upgrade_request_status"),
        sa.CheckConstraint("quoted_amount >= 0 AND quoted_amount <> 'NaN'::numeric", name="ck_upgrade_request_amount"), schema="public")
    op.create_table("registration_upgrade_events", *common_columns(),
        fk("registration_id", "tournament_registrations"), fk("request_id", "registration_upgrade_requests", nullable=True),
        sa.Column("source_version", sa.Integer(), nullable=False), fk("source_offering_id", "tournament_products"),
        fk("target_offering_id", "tournament_products"), fk("price_id", "prices"),
        sa.Column("product_name", sa.String(255), nullable=False), sa.Column("product_description", sa.Text(), nullable=False),
        sa.Column("price_amount", sa.Numeric(12, 2), nullable=False), sa.Column("discount_increment", sa.Numeric(12, 2), nullable=False),
        sa.Column("mode", sa.String(16), nullable=False), sa.Column("decided_by_user_id", sa.Uuid(), nullable=False),
        sa.UniqueConstraint("registration_id", "source_version", name="uq_upgrade_event_version"),
        sa.UniqueConstraint("request_id", name="uq_upgrade_event_request"),
        sa.CheckConstraint("mode IN ('paid', 'complimentary')", name="ck_upgrade_event_mode"),
        sa.CheckConstraint("price_amount >= 0 AND price_amount <> 'NaN'::numeric AND discount_increment >= 0 AND discount_increment <> 'NaN'::numeric", name="ck_upgrade_event_amounts"), schema="public")



def downgrade() -> None:
    op.drop_table("registration_upgrade_events", schema="public")
    op.drop_table("registration_upgrade_requests", schema="public")

    op.create_unique_constraint("uq_payments_order_id", "payments", ["order_id"], schema="public")
