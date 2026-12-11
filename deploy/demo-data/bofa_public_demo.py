"""Idempotent public-source Bank of America catalog demo for Ledger.

This is an explicit, one-time demo fixture. It contains no customer data and
does not claim to represent Bank of America's internal systems, ownership,
approvals, or current contractual terms. All populated facts were translated
from the public sources named below and observed on 2026-10-29.

The module is designed to be bind-mounted read-only into the Banking Dashboard
package and invoked with ``bench --site <site> execute``. It uses Ledger's
governed service functions for every catalog mutation. Cleanup is intentionally
not automatic; ``cleanup_manifest`` returns the exact owned records and safe
deletion order for a separately approved removal operation.
"""

from __future__ import annotations

import json

import frappe

from banking_dashboard import object_kind_api, object_type_api
from banking_dashboard.api import classifications as classification_api
from banking_dashboard.api import content as content_api
from banking_dashboard.api import link as link_api
from banking_dashboard.api import metadata_governance
from banking_dashboard.api import named_object as named_object_api
from banking_dashboard.domain.classification.catalog import (
    AUDIENCE_SCHEME,
    BUSINESS_CAPABILITY_SCHEME,
    ensure_starter_schemes,
)
from banking_dashboard.domain.content.revision import PUBLICATION_FLAG
from banking_dashboard.materialization import naming


DATASET_ID = "BOFA_PUBLIC_DEMO_2026"
DATASET_VERSION = 1
OBSERVED_ON = "2026-10-29"
PREFIX = "BOFA_PUBLIC_DEMO_"

PRODUCT_PAGE = "https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/"
OFFER_DISCLOSURE = (
    "https://secure.bankofamerica.com/apply-now-services/credit-cards/rest/"
    "get-disclosures/v1/usa/show-in-browser?cId=4079158&isMobile=true&locale=en_US&poCd=4V"
)
CATEGORY_PAGE = (
    "https://www.bankofamerica.com/credit-cards/products/cash-back-credit-card/"
    "cash-back-category-choices/"
)
CARD_AGREEMENT = (
    "https://www.bankofamerica.com/content/documents/creditcard/"
    "bank_of_america_customized_cash_rewards_english.pdf"
)
REWARDS_PAGE = "https://info.bankofamerica.com/en/rewards/bofa-rewards"
REWARDS_TRANSITION = (
    "https://newsroom.bankofamerica.com/content/newsroom/press-releases/2026/02/"
    "new-bofa-rewards--program-to-reach-millions-more-clients-with-ex.html"
)

DISCLAIMER = (
    "Public-source demonstration metadata only. It does not represent Bank of "
    "America internal systems, approvals, ownership, customer data, or a current "
    "contractual offer. Verify all terms against the cited source before use."
)

PRODUCT_TYPE = "BOFA_PUBLIC_DEMO_CONSUMER_CREDIT_CARD"
OFFER_TYPE = "BOFA_PUBLIC_DEMO_CARD_ACQUISITION_OFFER"
PRICING_TYPE = "BOFA_PUBLIC_DEMO_CARD_PRICING_SCHEDULE"
PROGRAM_TYPE = "BOFA_PUBLIC_DEMO_RELATIONSHIP_REWARDS_PROGRAM"
DISCLOSURE_TYPE = "BOFA_PUBLIC_DEMO_CREDIT_CARD_DISCLOSURE"


def _field(
    key,
    label,
    data_type="Data",
    *,
    required=False,
    unique=False,
    options=None,
    instructions=None,
):
    return {
        "field_key": key,
        "friendly_name": label,
        "data_type": data_type,
        "required": required,
        "unique_identifier": unique,
        "options": options,
        "instructions": instructions,
    }


def _group(key, label, fields, *, repeatable=False, instructions=None):
    return {
        "database_name": key,
        "friendly_name": label,
        "repeatable": repeatable,
        "instructions": instructions,
        "fields": tuple(fields),
    }


PROVENANCE_GROUP = _group(
    "source_provenance",
    "Source and provenance",
    (
        _field("source_dataset_id", "Demo dataset ID", required=True),
        _field("source_public_only", "Public sources only", "Check", required=True),
        _field("source_observed_on", "Observed on", "Date", required=True),
        _field("source_authority", "Source authority", required=True),
        _field("source_primary_url", "Primary source URL", "Small Text", required=True),
        _field("source_secondary_url", "Secondary source URL", "Small Text"),
        _field("source_evidence_note", "Evidence note", "Long Text"),
        _field("source_demo_disclaimer", "Demo disclaimer", "Long Text", required=True),
        _field(
            "source_internal_record_reference",
            "Internal record reference",
            instructions="Optional transition field; intentionally blank in this public demo.",
        ),
        _field(
            "source_internal_approval_reference",
            "Internal approval reference",
            instructions="Optional transition field; intentionally blank in this public demo.",
        ),
    ),
    instructions="Public evidence and explicit boundaries for the demo translation.",
)


PRODUCT_GROUPS = (
    _group(
        "product_identity",
        "Product identity",
        (
            _field("product_catalog_code", "Catalog code", required=True, unique=True),
            _field("product_marketing_name", "Marketing name", required=True),
            _field("product_legal_name", "Legal name"),
            _field(
                "product_family",
                "Product family",
                "Select",
                required=True,
                options="Credit card\nDeposit account\nLoan\nMortgage\nInvestment\nOther",
            ),
            _field(
                "product_subtype",
                "Product subtype",
                "Select",
                options="Cash-back rewards\nPoints rewards\nTravel rewards\nSecured\nOther",
            ),
            _field("product_issuer_legal_entity", "Issuer legal entity"),
            _field("product_market_country", "Market country"),
            _field("product_customer_segment", "Customer segment"),
            _field("product_reward_currency", "Reward currency"),
            _field("product_rewards_expire_while_open", "Rewards do not expire while open", "Check"),
            _field(
                "product_availability_status",
                "Availability status",
                "Select",
                options="Available\nLimited availability\nRetired\nUnknown",
            ),
            _field("product_customer_summary", "Customer-facing summary", "Long Text"),
            _field("product_application_channels", "Application channels", "Small Text"),
        ),
        instructions="Stable catalog identity and public positioning.",
    ),
    _group(
        "product_reward_rules",
        "Reward earning rules",
        (
            _field("reward_component_code", "Component code", required=True),
            _field("reward_category_name", "Category name", required=True),
            _field("reward_base_rate_percent", "Base rate (%)", "Float"),
            _field("reward_promotional_bonus_percent", "First-year bonus (%)", "Float"),
            _field("reward_displayed_rate_percent", "Displayed first-year rate (%)", "Float"),
            _field("reward_quarterly_combined_cap", "Combined quarterly cap", "Currency"),
            _field("reward_post_cap_rate_percent", "Rate after cap (%)", "Float"),
            _field("reward_rule_note", "Rule note", "Long Text"),
        ),
        repeatable=True,
        instructions="Normalized earning components; the choice and grocery rules share one cap.",
    ),
    _group(
        "product_choice_category",
        "Choice-category controls",
        (
            _field("choice_default_category", "Default category"),
            _field("choice_available_categories", "Available categories", "Long Text"),
            _field("choice_change_frequency", "Change frequency"),
            _field("choice_change_channels", "Change channels", "Small Text"),
            _field("choice_first_year_duration", "First-year promotion duration", "Small Text"),
            _field("choice_eligible_purchase_definition", "Eligible purchase definition", "Long Text"),
            _field("choice_excluded_transactions", "Excluded transactions", "Long Text"),
        ),
        instructions="Customer selection and qualification behavior from the public disclosure.",
    ),
    _group(
        "product_redemption_methods",
        "Redemption methods",
        (
            _field("redemption_method_code", "Method code", required=True),
            _field("redemption_method_name", "Method name", required=True),
            _field("redemption_minimum_amount", "Minimum amount", "Currency"),
            _field("redemption_automatic_eligible", "Automatic redemption eligible", "Check"),
            _field("redemption_notes", "Notes", "Long Text"),
        ),
        repeatable=True,
        instructions="Public redemption channels and minimums.",
    ),
    _group(
        "product_features",
        "Customer features",
        (
            _field("feature_code", "Feature code", required=True),
            _field("feature_name", "Feature name", required=True),
            _field("feature_description", "Feature description", "Long Text"),
        ),
        repeatable=True,
        instructions="Publicly described security, servicing and payment features.",
    ),
    PROVENANCE_GROUP,
)


OFFER_GROUPS = (
    _group(
        "offer_identity",
        "Offer identity",
        (
            _field("offer_catalog_code", "Catalog code", required=True, unique=True),
            _field("offer_name", "Offer name", required=True),
            _field(
                "offer_type",
                "Offer type",
                "Select",
                required=True,
                options="Acquisition\nRetention\nCross-sell\nServicing\nOther",
            ),
            _field(
                "offer_channel",
                "Primary channel",
                "Select",
                options="Online\nMobile\nBranch\nPhone\nMail\nOther",
            ),
            _field("offer_market_country", "Market country"),
            _field("offer_audience_summary", "Audience summary", "Long Text"),
            _field(
                "offer_status",
                "Offer status",
                "Select",
                options="Observed active\nObserved inactive\nHistorical\nUnknown",
            ),
            _field("offer_public_priority_code", "Public priority code"),
            _field("offer_availability_statement", "Availability statement", "Long Text"),
        ),
        instructions="The customer-facing acquisition proposition as publicly observed.",
    ),
    _group(
        "offer_qualification",
        "Qualification and fulfillment",
        (
            _field("offer_bonus_amount", "Bonus amount", "Currency"),
            _field("offer_bonus_currency", "Bonus currency"),
            _field("offer_spend_threshold", "Spend threshold", "Currency"),
            _field("offer_qualification_window_days", "Qualification window (days)", "Int"),
            _field("offer_fulfillment_timing", "Fulfillment timing", "Small Text"),
            _field("offer_new_account_only", "New account only", "Check"),
            _field("offer_one_bonus_per_account", "One bonus per new account", "Check"),
            _field("offer_active_charging_required", "Active charging privileges required", "Check"),
            _field("offer_conversion_request_eligible", "Product conversion eligible", "Check"),
            _field("offer_tax_treatment_note", "Tax treatment note", "Long Text"),
            _field("offer_start_date", "Public start date", "Date"),
            _field("offer_end_date", "Public end date", "Date"),
            _field("offer_no_public_expiration", "No public expiration stated", "Check"),
        ),
        instructions="Qualification facts; blank dates are deliberate when no date is published.",
    ),
    _group(
        "offer_promotional_terms",
        "Promotional terms",
        (
            _field("promotion_term_code", "Term code", required=True),
            _field(
                "promotion_term_type",
                "Term type",
                "Select",
                required=True,
                options="Cash bonus\nCash-back promotion\nIntroductory APR\nIntroductory fee",
            ),
            _field("promotion_rate_percent", "Rate (%)", "Float"),
            _field("promotion_amount", "Amount", "Currency"),
            _field("promotion_duration_value", "Duration value", "Int"),
            _field(
                "promotion_duration_unit",
                "Duration unit",
                "Select",
                options="Days\nMonths\nYears\nBilling cycles",
            ),
            _field("promotion_eligibility_window_days", "Eligibility window (days)", "Int"),
            _field("promotion_transition_to", "Transition after promotion", "Long Text"),
            _field("promotion_exclusion_note", "Exclusion note", "Long Text"),
        ),
        repeatable=True,
        instructions="Separate incentive phases instead of flattening them into one current value.",
    ),
    _group(
        "offer_application",
        "Application and eligibility",
        (
            _field("application_apply_url", "Apply URL", "Small Text"),
            _field("application_prequalify_url", "Prequalification URL", "Small Text"),
            _field("application_residency_eligibility", "Residency eligibility", "Long Text"),
            _field("application_existing_card_lookback_months", "Existing-card lookback (months)", "Int"),
            _field("application_credit_approval_note", "Credit approval note", "Long Text"),
        ),
        instructions="Public application constraints, not applicant or customer data.",
    ),
    _group(
        "offer_internal_governance",
        "Internal governance (unpopulated)",
        (
            _field("offer_internal_campaign_id", "Internal campaign ID"),
            _field("offer_internal_marketing_owner", "Internal marketing owner"),
            _field("offer_internal_campaign_budget", "Campaign budget", "Currency"),
            _field("offer_internal_approval_reference", "Approval reference"),
        ),
        instructions="Transition-ready internal metadata. Values are intentionally blank.",
    ),
    PROVENANCE_GROUP,
)


PRICING_GROUPS = (
    _group(
        "pricing_identity",
        "Pricing identity",
        (
            _field("pricing_catalog_code", "Catalog code", required=True, unique=True),
            _field("pricing_schedule_name", "Schedule name", required=True),
            _field("pricing_currency", "Currency"),
            _field("pricing_market_country", "Market country"),
            _field(
                "pricing_status",
                "Pricing status",
                "Select",
                options="Observed current\nHistorical\nPlanned\nUnknown",
            ),
            _field("pricing_actual_terms_vary", "Actual pricing varies by applicant", "Check"),
        ),
        instructions="A dated public snapshot, not a promise of future pricing.",
    ),
    _group(
        "pricing_rate_terms",
        "Rate terms",
        (
            _field("rate_term_code", "Term code", required=True),
            _field("rate_balance_type", "Balance type", required=True),
            _field("rate_intro_apr_percent", "Introductory APR (%)", "Float"),
            _field("rate_intro_duration_cycles", "Intro duration (billing cycles)", "Int"),
            _field("rate_intro_eligibility_days", "Intro eligibility window (days)", "Int"),
            _field("rate_standard_apr_min", "Standard APR minimum (%)", "Float"),
            _field("rate_standard_apr_max", "Standard APR maximum (%)", "Float"),
            _field("rate_reference_index", "Reference index"),
            _field("rate_margin_min", "Margin minimum (%)", "Float"),
            _field("rate_margin_max", "Margin maximum (%)", "Float"),
            _field("rate_daily_periodic_min", "Daily periodic rate minimum (%)", "Float"),
            _field("rate_daily_periodic_max", "Daily periodic rate maximum (%)", "Float"),
            _field("rate_condition_note", "Condition note", "Long Text"),
        ),
        repeatable=True,
        instructions="APR ranges and their public index/margin decomposition.",
    ),
    _group(
        "pricing_fee_terms",
        "Fee terms",
        (
            _field("fee_term_code", "Fee code", required=True),
            _field("fee_name", "Fee name", required=True),
            _field("fee_type", "Fee type"),
            _field("fee_amount", "Amount", "Currency"),
            _field("fee_max_amount", "Maximum amount", "Currency"),
            _field("fee_percent", "Rate (%)", "Float"),
            _field("fee_intro_percent", "Introductory rate (%)", "Float"),
            _field("fee_intro_days", "Introductory period (days)", "Int"),
            _field("fee_notes", "Notes", "Long Text"),
        ),
        repeatable=True,
        instructions="Annual, transaction, penalty and plan fees kept as distinct terms.",
    ),
    _group(
        "pricing_interest_policy",
        "Interest and payment policy",
        (
            _field("policy_reference_rate_as_of", "Reference-rate date", "Date"),
            _field("policy_reference_rate_percent", "Reference-rate value (%)", "Float"),
            _field("policy_minimum_grace_days", "Minimum grace period (days)", "Int"),
            _field("policy_purchase_balance_method", "Balance calculation method", "Long Text"),
            _field("policy_penalty_apr_trigger", "Penalty APR trigger", "Long Text"),
            _field("policy_penalty_apr_max", "Penalty APR maximum (%)", "Float"),
            _field("policy_penalty_apr_duration", "Penalty APR duration", "Small Text"),
            _field("policy_minimum_payment_allocation", "Minimum-payment allocation", "Long Text"),
            _field("policy_excess_payment_allocation", "Excess-payment allocation", "Long Text"),
            _field("policy_cash_interest_start", "Cash/transfer interest start", "Small Text"),
        ),
        instructions="Additional public pricing mechanics needed to interpret headline rates.",
    ),
    PROVENANCE_GROUP,
)


PROGRAM_GROUPS = (
    _group(
        "program_identity",
        "Program identity",
        (
            _field("program_catalog_code", "Catalog code", required=True, unique=True),
            _field("program_public_name", "Program name", required=True),
            _field(
                "program_status",
                "Program status",
                "Select",
                options="Active\nReplaced\nRetired\nPlanned\nUnknown",
            ),
            _field("program_category", "Program category"),
            _field("program_sponsor", "Public sponsor"),
            _field("program_market_country", "Market country"),
            _field("program_launched_on", "Launched on", "Date"),
            _field("program_transition_effective_on", "Transition effective on", "Date"),
            _field("program_participation_fee", "Participation fee", "Currency"),
            _field("program_participant_requirement", "Participant requirement", "Long Text"),
            _field("program_summary", "Program summary", "Long Text"),
        ),
        instructions="Public program identity and lifecycle facts.",
    ),
    _group(
        "program_eligibility",
        "Eligibility and tier administration",
        (
            _field("eligibility_checking_required", "Eligible checking account required", "Check"),
            _field("eligibility_program_minimum_balance", "Program minimum balance", "Currency"),
            _field("eligibility_balance_measurement", "Balance measurement", "Long Text"),
            _field("eligibility_first_30_day_daily_review", "First 30 days reviewed daily", "Check"),
            _field("eligibility_benefit_activation_days", "Benefit activation window (days)", "Int"),
            _field("eligibility_automatic_tier_upgrade", "Automatic tier upgrades", "Check"),
            _field("eligibility_annual_review_rule", "Annual review rule", "Long Text"),
            _field("eligibility_grace_period_months", "Grace period (months)", "Int"),
            _field("eligibility_note", "Eligibility note", "Long Text"),
        ),
        instructions="How public eligibility and tier movement are determined.",
    ),
    _group(
        "program_qualifying_assets",
        "Qualifying assets",
        (
            _field("asset_code", "Asset code", required=True),
            _field("asset_name", "Asset name", required=True),
            _field("asset_included", "Included", "Check"),
            _field("asset_note", "Asset note", "Long Text"),
        ),
        repeatable=True,
        instructions="Publicly listed balance sources for eligibility.",
    ),
    _group(
        "program_tiers",
        "Program tiers",
        (
            _field("tier_code", "Tier code", required=True),
            _field("tier_name", "Tier name", required=True),
            _field("tier_minimum_balance", "Minimum balance", "Currency"),
            _field("tier_maximum_balance", "Maximum balance (exclusive)", "Currency"),
            _field("tier_credit_card_bonus_percent", "Eligible-card rewards bonus (%)", "Float"),
            _field("tier_subscription_credit_monthly", "Monthly subscription credit", "Currency"),
            _field("tier_predecessor_name", "Predecessor tier"),
            _field("tier_transition_target", "Transition target tier"),
            _field("tier_notes", "Tier notes", "Long Text"),
        ),
        repeatable=True,
        instructions="Thresholds, example benefits and legacy-to-current mappings.",
    ),
    _group(
        "program_benefits",
        "Program benefits",
        (
            _field("benefit_code", "Benefit code", required=True),
            _field("benefit_name", "Benefit name", required=True),
            _field("benefit_eligible_tiers", "Eligible tiers", "Small Text"),
            _field("benefit_limit_or_activation", "Limit or activation", "Small Text"),
            _field("benefit_description", "Benefit description", "Long Text"),
        ),
        repeatable=True,
        instructions="Representative public benefits; not an exhaustive entitlement engine.",
    ),
    _group(
        "program_transition",
        "Program transition",
        (
            _field("transition_predecessor_program", "Predecessor program"),
            _field("transition_successor_program", "Successor program"),
            _field("transition_automatic_enrollment", "Automatic enrollment", "Check"),
            _field("transition_customer_action_required", "Customer action required", "Check"),
            _field("transition_business_variant_unchanged", "Business variant remains unchanged", "Check"),
            _field("transition_summary", "Transition summary", "Long Text"),
        ),
        instructions="Real May 2026 transition without inventing an exact retirement date.",
    ),
    _group(
        "program_internal_governance",
        "Internal governance (unpopulated)",
        (
            _field("program_internal_id", "Internal program ID"),
            _field("program_internal_owner", "Internal program owner"),
            _field("program_internal_approval_reference", "Approval reference"),
        ),
        instructions="Transition-ready internal metadata. Values are intentionally blank.",
    ),
    PROVENANCE_GROUP,
)


DISCLOSURE_GROUPS = (
    _group(
        "disclosure_identity",
        "Disclosure identity",
        (
            _field("disclosure_catalog_code", "Catalog code", required=True, unique=True),
            _field("disclosure_document_title", "Document title", required=True),
            _field("disclosure_document_type", "Document type"),
            _field("disclosure_issuer", "Issuer"),
            _field("disclosure_market_country", "Market country"),
            _field("disclosure_jurisdiction", "Jurisdiction", "Small Text"),
            _field("disclosure_language", "Language"),
            _field(
                "disclosure_document_status",
                "Document status",
                "Select",
                options="Observed current\nHistorical\nSuperseded\nUnknown",
            ),
            _field("disclosure_is_demo_compilation", "Demo compilation", "Check"),
            _field("disclosure_public_scope_note", "Public scope note", "Long Text"),
        ),
        instructions="This object is explicitly a catalog package, not one official bank document.",
    ),
    _group(
        "disclosure_artifacts",
        "Source artifacts",
        (
            _field("artifact_code", "Artifact code", required=True),
            _field("artifact_title", "Artifact title", required=True),
            _field("artifact_format", "Format"),
            _field("artifact_url", "URL", "Small Text", required=True),
            _field("artifact_source_date", "Source date", "Date"),
            _field("artifact_retrieved_on", "Retrieved on", "Date"),
            _field("artifact_page_count", "Page count", "Int"),
            _field("artifact_source_identifier", "Source identifier", "Small Text"),
            _field(
                "artifact_checksum_sha256",
                "Checksum (SHA-256)",
                instructions="Blank until an approved document-ingestion process captures the binary.",
            ),
        ),
        repeatable=True,
        instructions="Separate public pages and PDFs with retrieval metadata.",
    ),
    _group(
        "disclosure_topics",
        "Disclosure topics",
        (
            _field("topic_code", "Topic code", required=True),
            _field("topic_name", "Topic name", required=True),
            _field("topic_summary", "Summary", "Long Text"),
            _field("topic_source_artifact_code", "Source artifact code"),
            _field("topic_location_reference", "Location reference", "Small Text"),
        ),
        repeatable=True,
        instructions="Searchable coverage map into the public evidence package.",
    ),
    _group(
        "disclosure_eligibility",
        "Application eligibility",
        (
            _field("eligibility_minimum_age_standard", "Minimum age", "Int"),
            _field("eligibility_minimum_age_puerto_rico", "Puerto Rico minimum age", "Int"),
            _field("eligibility_residencies", "Eligible residences", "Long Text"),
            _field("eligibility_existing_card_lookback_months", "Existing-card lookback (months)", "Int"),
            _field("eligibility_credit_report_authorized", "Credit report authorization stated", "Check"),
            _field("eligibility_authorized_user_note", "Authorized-user information note", "Long Text"),
        ),
        instructions="Public application conditions represented as metadata, never applicant records.",
    ),
    _group(
        "disclosure_records_governance",
        "Records governance (unpopulated)",
        (
            _field("records_effective_from", "Effective from", "Date"),
            _field("records_effective_to", "Effective to", "Date"),
            _field("records_supersedes_code", "Supersedes code"),
            _field("records_retention_class", "Retention class"),
            _field("records_legal_owner", "Legal owner"),
            _field("records_approval_reference", "Approval reference"),
        ),
        instructions="Optional bank-controlled metadata. Values are intentionally blank.",
    ),
    PROVENANCE_GROUP,
)


OBJECT_TYPES = (
    {
        "kind": "Product",
        "code": PRODUCT_TYPE,
        "name": "Consumer credit card",
        "prefix": "CCR",
        "groups": PRODUCT_GROUPS,
    },
    {
        "kind": "Offer",
        "code": OFFER_TYPE,
        "name": "Card acquisition offer",
        "prefix": "CCAO",
        "groups": OFFER_GROUPS,
    },
    {
        "kind": "Pricing",
        "code": PRICING_TYPE,
        "name": "Credit card pricing schedule",
        "prefix": "CCPS",
        "groups": PRICING_GROUPS,
    },
    {
        "kind": "Program",
        "code": PROGRAM_TYPE,
        "name": "Relationship rewards program",
        "prefix": "RRP",
        "program_type": ("BOFA_PUBLIC_DEMO_LOYALTY", "Relationship loyalty"),
        "program_owner": ("BOFA_PUBLIC_DEMO_CONSUMER_BANK", "Bank of America"),
        "groups": PROGRAM_GROUPS,
    },
    {
        "kind": "Disclosure",
        "code": DISCLOSURE_TYPE,
        "name": "Credit card disclosure package",
        "prefix": "CCDP",
        "groups": DISCLOSURE_GROUPS,
    },
)


PRICING_DRAFT_GROUP = _group(
    "pricing_transition_controls",
    "Transition controls (Draft)",
    (
        _field("draft_pricing_strategy_id", "Pricing strategy ID"),
        _field("draft_risk_grade_applicability", "Risk-grade applicability", "Long Text"),
        _field("draft_approval_reference", "Approval reference"),
        _field("draft_change_control_ticket", "Change-control ticket"),
        _field("draft_profitability_segment", "Profitability segment"),
    ),
    instructions=(
        "Additive proposal for translating the public schedule into internal pricing governance. "
        "All values remain unpopulated in this public demo."
    ),
)


CLASSIFICATION_VALUES = (
    {
        "key": "prospect",
        "scheme": AUDIENCE_SCHEME,
        "code": "BOFA_PUBLIC_DEMO_AUD_CONSUMER_CARD_PROSPECT",
        "label": "Consumer card prospect",
        "description": "People evaluating or applying for a consumer credit card.",
        "category": "Acquisition",
    },
    {
        "key": "cardholder",
        "scheme": AUDIENCE_SCHEME,
        "code": "BOFA_PUBLIC_DEMO_AUD_CONSUMER_CARDHOLDER",
        "label": "Consumer cardholder",
        "description": "People holding a consumer credit card relationship.",
        "category": "Servicing",
    },
    {
        "key": "relationship_client",
        "scheme": AUDIENCE_SCHEME,
        "code": "BOFA_PUBLIC_DEMO_AUD_RELATIONSHIP_BANKING_CLIENT",
        "label": "Relationship banking client",
        "description": "Clients whose combined banking and investing relationship drives benefits.",
        "category": "Relationship",
    },
    {
        "key": "eligible_checking_client",
        "scheme": AUDIENCE_SCHEME,
        "code": "BOFA_PUBLIC_DEMO_AUD_ELIGIBLE_CHECKING_CLIENT",
        "label": "Eligible checking client",
        "description": "Clients with an eligible personal checking account for program participation.",
        "category": "Eligibility",
    },
    {
        "key": "card_product_management",
        "scheme": BUSINESS_CAPABILITY_SCHEME,
        "code": "BOFA_PUBLIC_DEMO_CAP_CARD_PRODUCT_MANAGEMENT",
        "label": "Card product management",
        "description": "Define and govern a consumer card proposition and its reusable rules.",
        "category": "Product",
    },
    {
        "key": "acquisition_marketing",
        "scheme": BUSINESS_CAPABILITY_SCHEME,
        "code": "BOFA_PUBLIC_DEMO_CAP_CARD_ACQUISITION_MARKETING",
        "label": "Card acquisition marketing",
        "description": "Structure acquisition incentives, eligibility and fulfillment terms.",
        "category": "Marketing",
    },
    {
        "key": "consumer_card_pricing",
        "scheme": BUSINESS_CAPABILITY_SCHEME,
        "code": "BOFA_PUBLIC_DEMO_CAP_CONSUMER_CARD_PRICING",
        "label": "Consumer card pricing",
        "description": "Govern card rates, fees, effective periods and pricing evidence.",
        "category": "Pricing",
    },
    {
        "key": "loyalty_rewards",
        "scheme": BUSINESS_CAPABILITY_SCHEME,
        "code": "BOFA_PUBLIC_DEMO_CAP_LOYALTY_REWARDS",
        "label": "Loyalty and rewards",
        "description": "Define tiers, eligibility, benefits and program transitions.",
        "category": "Rewards",
    },
    {
        "key": "disclosure_management",
        "scheme": BUSINESS_CAPABILITY_SCHEME,
        "code": "BOFA_PUBLIC_DEMO_CAP_DISCLOSURE_MANAGEMENT",
        "label": "Disclosure management",
        "description": "Catalog public evidence, governed topics and effective disclosure records.",
        "category": "Governance",
    },
)


def _provenance(primary, secondary, note, authority="Bank of America public website"):
    return {
        "source_dataset_id": DATASET_ID,
        "source_public_only": 1,
        "source_observed_on": OBSERVED_ON,
        "source_authority": authority,
        "source_primary_url": primary,
        "source_secondary_url": secondary,
        "source_evidence_note": note,
        "source_demo_disclaimer": DISCLAIMER,
    }


PRODUCT_CONTENT = {
    "product_catalog_code": "BOFA-PUBLIC-DEMO-PRODUCT-CCR",
    "product_marketing_name": "Bank of America® Customized Cash Rewards Credit Card",
    "product_legal_name": "Bank of America® Customized Cash Rewards credit card",
    "product_family": "Credit card",
    "product_subtype": "Cash-back rewards",
    "product_issuer_legal_entity": "Bank of America, N.A.",
    "product_market_country": "United States",
    "product_customer_segment": "Consumer",
    "product_reward_currency": "Cash rewards",
    "product_rewards_expire_while_open": 1,
    "product_availability_status": "Available",
    "product_customer_summary": (
        "A no-annual-fee cash-back card with a customer-selected bonus category, "
        "automatic grocery and wholesale-club rewards, and a relationship-rewards connection."
    ),
    "product_application_channels": "Online; prequalification and phone paths are publicly presented.",
    "product_reward_rules": [
        {
            "reward_component_code": "CHOICE_GAS_EV",
            "reward_category_name": "Gas & EV Charging Stations",
            "reward_base_rate_percent": 3,
            "reward_promotional_bonus_percent": 3,
            "reward_displayed_rate_percent": 6,
            "reward_quarterly_combined_cap": 2500,
            "reward_post_cap_rate_percent": 1,
            "reward_rule_note": "Default choice category; selectable once per calendar month.",
        },
        {
            "reward_component_code": "CHOICE_ONLINE",
            "reward_category_name": "Online Shopping",
            "reward_base_rate_percent": 3,
            "reward_promotional_bonus_percent": 3,
            "reward_displayed_rate_percent": 6,
            "reward_quarterly_combined_cap": 2500,
            "reward_post_cap_rate_percent": 1,
            "reward_rule_note": "Includes eligible cable, internet, phone-plan and streaming purchases.",
        },
        {
            "reward_component_code": "CHOICE_DINING",
            "reward_category_name": "Dining",
            "reward_base_rate_percent": 3,
            "reward_promotional_bonus_percent": 3,
            "reward_displayed_rate_percent": 6,
            "reward_quarterly_combined_cap": 2500,
            "reward_post_cap_rate_percent": 1,
            "reward_rule_note": "One of six publicly listed choice categories.",
        },
        {
            "reward_component_code": "CHOICE_TRAVEL",
            "reward_category_name": "Travel",
            "reward_base_rate_percent": 3,
            "reward_promotional_bonus_percent": 3,
            "reward_displayed_rate_percent": 6,
            "reward_quarterly_combined_cap": 2500,
            "reward_post_cap_rate_percent": 1,
            "reward_rule_note": "One of six publicly listed choice categories.",
        },
        {
            "reward_component_code": "CHOICE_DRUG_STORE",
            "reward_category_name": "Drug Stores & Pharmacies",
            "reward_base_rate_percent": 3,
            "reward_promotional_bonus_percent": 3,
            "reward_displayed_rate_percent": 6,
            "reward_quarterly_combined_cap": 2500,
            "reward_post_cap_rate_percent": 1,
            "reward_rule_note": "One of six publicly listed choice categories.",
        },
        {
            "reward_component_code": "CHOICE_HOME",
            "reward_category_name": "Home Improvement & Furnishings",
            "reward_base_rate_percent": 3,
            "reward_promotional_bonus_percent": 3,
            "reward_displayed_rate_percent": 6,
            "reward_quarterly_combined_cap": 2500,
            "reward_post_cap_rate_percent": 1,
            "reward_rule_note": "One of six publicly listed choice categories.",
        },
        {
            "reward_component_code": "GROCERY_WHOLESALE",
            "reward_category_name": "Grocery Stores & Wholesale Clubs",
            "reward_base_rate_percent": 2,
            "reward_promotional_bonus_percent": 0,
            "reward_displayed_rate_percent": 2,
            "reward_quarterly_combined_cap": 2500,
            "reward_post_cap_rate_percent": 1,
            "reward_rule_note": "Automatic category sharing the combined quarterly cap with the choice category.",
        },
        {
            "reward_component_code": "ALL_OTHER",
            "reward_category_name": "All Other Eligible Purchases",
            "reward_base_rate_percent": 1,
            "reward_promotional_bonus_percent": 0,
            "reward_displayed_rate_percent": 1,
            "reward_post_cap_rate_percent": 1,
            "reward_rule_note": "Unlimited base cash rewards on other eligible net purchases.",
        },
    ],
    "choice_default_category": "Gas & EV Charging Stations",
    "choice_available_categories": (
        "Gas & EV Charging Stations; Online Shopping; Dining; Travel; Drug Stores & Pharmacies; "
        "Home Improvement & Furnishings"
    ),
    "choice_change_frequency": "Once per calendar month; no change retains the current category.",
    "choice_change_channels": "Online Banking or the Mobile Banking app.",
    "choice_first_year_duration": "The additional 3% applies during the first year after account opening.",
    "choice_eligible_purchase_definition": (
        "Net purchases are purchases less returns, credits and adjustments, subject to merchant-category rules."
    ),
    "choice_excluded_transactions": (
        "Balance transfers, cash advances, fees, interest, fraudulent transactions and certain other charges "
        "do not earn cash rewards."
    ),
    "product_redemption_methods": [
        {
            "redemption_method_code": "STATEMENT_CREDIT",
            "redemption_method_name": "Statement credit",
            "redemption_notes": "Redeem any amount at any time; not eligible for automatic redemption enrollment.",
        },
        {
            "redemption_method_code": "BOFA_DEPOSIT",
            "redemption_method_name": "Eligible Bank of America checking or savings deposit",
            "redemption_automatic_eligible": 1,
            "redemption_minimum_amount": 25,
            "redemption_notes": "Any amount manually; automatic redemptions begin at $25.",
        },
        {
            "redemption_method_code": "MERRILL_CREDIT",
            "redemption_method_name": "Credit to an eligible Merrill account",
            "redemption_automatic_eligible": 1,
            "redemption_minimum_amount": 25,
            "redemption_notes": "Any amount manually; automatic redemptions begin at $25.",
        },
        {
            "redemption_method_code": "AMAZON_PAYPAL",
            "redemption_method_name": "Eligible Amazon.com or PayPal purchase",
            "redemption_notes": "Redeem against eligible purchases at checkout.",
        },
        {
            "redemption_method_code": "MERRILL_529",
            "redemption_method_name": "Qualifying Merrill 529 contribution",
            "redemption_minimum_amount": 25,
            "redemption_notes": "Not eligible for automatic redemption enrollment.",
        },
        {
            "redemption_method_code": "CHECK",
            "redemption_method_name": "Check",
            "redemption_minimum_amount": 25,
            "redemption_notes": "Not eligible for automatic redemption enrollment.",
        },
    ],
    "product_features": [
        {
            "feature_code": "FRAUD_PROTECTION",
            "feature_name": "Fraud monitoring and $0 Liability Guarantee",
            "feature_description": "Public page describes abnormal-pattern monitoring and zero liability for fraudulent transactions.",
        },
        {
            "feature_code": "BALANCE_CONNECT",
            "feature_name": "Balance Connect®",
            "feature_description": "Optional overdraft-protection connection to an eligible checking account; other fees may apply.",
        },
        {
            "feature_code": "PAPERLESS",
            "feature_name": "Paperless statements",
            "feature_description": "Optional paperless credit-card statements.",
        },
        {
            "feature_code": "DIGITAL_WALLET",
            "feature_name": "Digital wallet support",
            "feature_description": "Public page lists Apple Pay, Google Pay and Samsung Pay.",
        },
        {
            "feature_code": "ONLINE_MOBILE",
            "feature_name": "Online and Mobile Banking",
            "feature_description": "Digital servicing for payments, transfers and available-credit review.",
        },
        {
            "feature_code": "ACCOUNT_ALERTS",
            "feature_name": "Account alerts",
            "feature_description": "Customer-configured email or text alerts for balances, due dates and payments.",
        },
    ],
    **_provenance(
        PRODUCT_PAGE,
        OFFER_DISCLOSURE,
        "Product positioning, earning, redemption and feature facts translated from official public pages.",
    ),
}


OFFER_CONTENT = {
    "offer_catalog_code": "BOFA-PUBLIC-DEMO-OFFER-CCR-ONLINE-20261029",
    "offer_name": "Customized Cash Rewards 2026 online acquisition offer",
    "offer_type": "Acquisition",
    "offer_channel": "Online",
    "offer_market_country": "United States",
    "offer_audience_summary": "Prospective consumer cardholders meeting the public application conditions.",
    "offer_status": "Observed active",
    "offer_public_priority_code": "QAF2XM",
    "offer_availability_statement": (
        "The product page states that the offer may not be available elsewhere after leaving the page."
    ),
    "offer_bonus_amount": 200,
    "offer_bonus_currency": "Cash rewards",
    "offer_spend_threshold": 1000,
    "offer_qualification_window_days": 90,
    "offer_fulfillment_timing": "Public page states qualification after purchases in the first 90 days.",
    "offer_new_account_only": 1,
    "offer_one_bonus_per_account": 1,
    "offer_active_charging_required": 1,
    "offer_conversion_request_eligible": 0,
    "offer_tax_treatment_note": (
        "The disclosure states the reward may be taxable and may be reported on an applicable tax form."
    ),
    "offer_no_public_expiration": 1,
    "offer_promotional_terms": [
        {
            "promotion_term_code": "ONLINE_BONUS",
            "promotion_term_type": "Cash bonus",
            "promotion_amount": 200,
            "promotion_duration_value": 90,
            "promotion_duration_unit": "Days",
            "promotion_transition_to": "$200 cash rewards after at least $1,000 in purchases.",
            "promotion_exclusion_note": "Limited to one bonus offer per new account; not for product conversions.",
        },
        {
            "promotion_term_code": "CHOICE_FIRST_YEAR",
            "promotion_term_type": "Cash-back promotion",
            "promotion_rate_percent": 3,
            "promotion_duration_value": 1,
            "promotion_duration_unit": "Years",
            "promotion_transition_to": "Choice-category rate returns from 6% total to the 3% standard category rate.",
            "promotion_exclusion_note": "No BofA Rewards tier bonus applies to this additional promotional cash reward.",
        },
        {
            "promotion_term_code": "PURCHASE_INTRO_APR",
            "promotion_term_type": "Introductory APR",
            "promotion_rate_percent": 0,
            "promotion_duration_value": 15,
            "promotion_duration_unit": "Billing cycles",
            "promotion_transition_to": "Variable purchase APR of 17.74% to 27.74% as publicly observed.",
        },
        {
            "promotion_term_code": "BALANCE_TRANSFER_INTRO_APR",
            "promotion_term_type": "Introductory APR",
            "promotion_rate_percent": 0,
            "promotion_duration_value": 15,
            "promotion_duration_unit": "Billing cycles",
            "promotion_eligibility_window_days": 60,
            "promotion_transition_to": "Variable balance-transfer APR of 17.74% to 27.74%.",
        },
        {
            "promotion_term_code": "BALANCE_TRANSFER_INTRO_FEE",
            "promotion_term_type": "Introductory fee",
            "promotion_rate_percent": 3,
            "promotion_duration_value": 60,
            "promotion_duration_unit": "Days",
            "promotion_transition_to": "5% of each future balance-transfer transaction.",
        },
    ],
    "application_residency_eligibility": (
        "Residential address in the 50 United States, Washington D.C., APO/FPO/DPO, Guam, Puerto Rico, "
        "Northern Mariana Islands, American Samoa or the U.S. Virgin Islands."
    ),
    "application_existing_card_lookback_months": 24,
    "application_credit_approval_note": (
        "Application is subject to credit review and the complete public terms; this catalog holds no applicant data."
    ),
    **_provenance(
        PRODUCT_PAGE,
        OFFER_DISCLOSURE,
        "Online offer facts separated from enduring product metadata and dated to the observation snapshot.",
    ),
}


PRICING_CONTENT = {
    "pricing_catalog_code": "BOFA-PUBLIC-DEMO-PRICING-CCR-20261029",
    "pricing_schedule_name": "Customized Cash Rewards rates and fees — observed 2026-10-29",
    "pricing_currency": "USD",
    "pricing_market_country": "United States",
    "pricing_status": "Observed current",
    "pricing_actual_terms_vary": 1,
    "pricing_rate_terms": [
        {
            "rate_term_code": "PURCHASE_APR",
            "rate_balance_type": "Purchases",
            "rate_intro_apr_percent": 0,
            "rate_intro_duration_cycles": 15,
            "rate_standard_apr_min": 17.74,
            "rate_standard_apr_max": 27.74,
            "rate_reference_index": "Highest U.S. Prime Rate in The Wall Street Journal Money Rates section",
            "rate_margin_min": 10.74,
            "rate_margin_max": 20.74,
            "rate_daily_periodic_min": 0.048602,
            "rate_daily_periodic_max": 0.076,
            "rate_condition_note": "Standard range is based on creditworthiness and varies with the Prime Rate.",
        },
        {
            "rate_term_code": "BALANCE_TRANSFER_APR",
            "rate_balance_type": "Balance transfers",
            "rate_intro_apr_percent": 0,
            "rate_intro_duration_cycles": 15,
            "rate_intro_eligibility_days": 60,
            "rate_standard_apr_min": 17.74,
            "rate_standard_apr_max": 27.74,
            "rate_reference_index": "Highest U.S. Prime Rate in The Wall Street Journal Money Rates section",
            "rate_margin_min": 10.74,
            "rate_margin_max": 20.74,
            "rate_daily_periodic_min": 0.048602,
            "rate_daily_periodic_max": 0.076,
            "rate_condition_note": "Introductory treatment applies only to transfers made in the first 60 days.",
        },
        {
            "rate_term_code": "DIRECT_CHECK_CASH_ADVANCE_APR",
            "rate_balance_type": "Direct-deposit and check cash advances",
            "rate_standard_apr_min": 20.74,
            "rate_standard_apr_max": 28.74,
            "rate_reference_index": "Highest U.S. Prime Rate in The Wall Street Journal Money Rates section",
            "rate_margin_min": 13.74,
            "rate_margin_max": 21.74,
            "rate_daily_periodic_min": 0.056821,
            "rate_daily_periodic_max": 0.078739,
        },
        {
            "rate_term_code": "BANK_CASH_ADVANCE_APR",
            "rate_balance_type": "Bank cash advances",
            "rate_standard_apr_min": 29.49,
            "rate_standard_apr_max": 29.49,
            "rate_reference_index": "Highest U.S. Prime Rate in The Wall Street Journal Money Rates section",
            "rate_margin_min": 22.49,
            "rate_margin_max": 22.49,
            "rate_daily_periodic_min": 0.080794,
            "rate_daily_periodic_max": 0.080794,
        },
    ],
    "pricing_fee_terms": [
        {
            "fee_term_code": "ANNUAL_FEE",
            "fee_name": "Annual fee",
            "fee_type": "Annual",
            "fee_amount": 0,
            "fee_notes": "The public disclosure states no annual fee.",
        },
        {
            "fee_term_code": "BALANCE_TRANSFER_FEE",
            "fee_name": "Balance transfer fee",
            "fee_type": "Transaction",
            "fee_percent": 5,
            "fee_intro_percent": 3,
            "fee_intro_days": 60,
            "fee_notes": "3% for eligible transfers during the first 60 days; 5% thereafter.",
        },
        {
            "fee_term_code": "DIRECT_CHECK_CASH_ADVANCE_FEE",
            "fee_name": "Direct-deposit and check cash-advance fee",
            "fee_type": "Transaction",
            "fee_percent": 5,
        },
        {
            "fee_term_code": "BANK_CASH_ADVANCE_FEE",
            "fee_name": "ATM, over-the-counter, same-day online and cash-equivalent advance fee",
            "fee_type": "Transaction",
            "fee_percent": 5,
        },
        {
            "fee_term_code": "FOREIGN_TRANSACTION_FEE",
            "fee_name": "Foreign transaction fee",
            "fee_type": "Transaction",
            "fee_percent": 3,
            "fee_notes": "3% of the U.S. dollar amount of each transaction made in a foreign currency.",
        },
        {
            "fee_term_code": "LATE_PAYMENT_FEE",
            "fee_name": "Late payment fee",
            "fee_type": "Penalty",
            "fee_amount": 30,
            "fee_max_amount": 41,
            "fee_notes": (
                "$30 initially and $41 for a subsequent occurrence within six billing cycles; capped by the "
                "minimum payment due and not assessed when the due-date balance is $100 or less."
            ),
        },
        {
            "fee_term_code": "CUSTOM_PAY_PLAN_FEE",
            "fee_name": "Monthly Custom Pay Plan fee",
            "fee_type": "Fixed finance charge",
            "fee_percent": 1.72,
            "fee_notes": "Public disclosure states the monthly plan fee will not exceed 1.72%.",
        },
    ],
    "policy_reference_rate_as_of": "2026-09-30",
    "policy_reference_rate_percent": 7,
    "policy_minimum_grace_days": 25,
    "policy_purchase_balance_method": "Average daily balance, including new purchases.",
    "policy_penalty_apr_trigger": "May apply to new transactions after a late payment.",
    "policy_penalty_apr_max": 29.99,
    "policy_penalty_apr_duration": "Indefinitely after application; no penalty APR on existing balances.",
    "policy_minimum_payment_allocation": (
        "Custom Pay Plan payment due first, then posted balances from the lowest APR upward."
    ),
    "policy_excess_payment_allocation": (
        "Amounts above the minimum are applied to higher-APR balances before lower-APR balances, then plans."
    ),
    "policy_cash_interest_start": "Interest begins on the transaction date for cash advances and balance transfers.",
    **_provenance(
        OFFER_DISCLOSURE,
        PRODUCT_PAGE,
        "Rates, reference index, daily periodic rates, fees and payment mechanics from the public disclosure.",
    ),
}


BOFA_REWARDS_CONTENT = {
    "program_catalog_code": "BOFA-PUBLIC-DEMO-PROGRAM-BOFA-REWARDS",
    "program_public_name": "BofA Rewards™",
    "program_status": "Active",
    "program_category": "Relationship loyalty",
    "program_sponsor": "Bank of America",
    "program_market_country": "United States",
    "program_launched_on": "2026-05-27",
    "program_transition_effective_on": "2026-05-27",
    "program_participation_fee": 0,
    "program_participant_requirement": "An eligible Bank of America personal checking account is required.",
    "program_summary": (
        "A relationship program with four balance-based tiers and benefits spanning eligible cards, banking, "
        "cash-back deals, identity monitoring, subscriptions and lifestyle offers."
    ),
    "eligibility_checking_required": 1,
    "eligibility_program_minimum_balance": 0,
    "eligibility_balance_measurement": (
        "Tier is based on the three-month average combined balance across qualifying Bank of America deposit "
        "and Merrill investment accounts."
    ),
    "eligibility_first_30_day_daily_review": 1,
    "eligibility_benefit_activation_days": 30,
    "eligibility_automatic_tier_upgrade": 1,
    "eligibility_annual_review_rule": (
        "Balances are reviewed monthly for upgrades; tier retention is evaluated at the next anniversary review."
    ),
    "eligibility_grace_period_months": 3,
    "eligibility_note": (
        "If the annual review no longer supports the tier, the public page describes notice and a three-month "
        "grace period before a downgrade."
    ),
    "program_qualifying_assets": [
        {
            "asset_code": "BOFA_DEPOSITS",
            "asset_name": "Eligible Bank of America deposit accounts",
            "asset_included": 1,
            "asset_note": "Includes identified checking, savings, money-market savings, CD and IRA accounts.",
        },
        {
            "asset_code": "MERRILL_INVESTMENTS",
            "asset_name": "Eligible Merrill investment accounts",
            "asset_included": 1,
            "asset_note": "Public source examples include Cash Management Accounts and IRAs.",
        },
        {
            "asset_code": "MERRILL_529",
            "asset_name": "529 plans appearing on a Merrill statement",
            "asset_included": 1,
        },
        {
            "asset_code": "REVOCABLE_TRUST",
            "asset_name": "Revocable grantor trust accounts",
            "asset_included": 1,
        },
    ],
    "program_tiers": [
        {
            "tier_code": "MEMBER",
            "tier_name": "Member",
            "tier_minimum_balance": 0,
            "tier_maximum_balance": 30000,
            "tier_credit_card_bonus_percent": 10,
            "tier_notes": "No minimum balance is required after the eligible checking-account requirement.",
        },
        {
            "tier_code": "PREFERRED_PLUS",
            "tier_name": "Preferred Plus",
            "tier_minimum_balance": 30000,
            "tier_maximum_balance": 100000,
            "tier_credit_card_bonus_percent": 25,
            "tier_predecessor_name": "Preferred Rewards Gold and Platinum",
        },
        {
            "tier_code": "PREFERRED_HONORS",
            "tier_name": "Preferred Honors",
            "tier_minimum_balance": 100000,
            "tier_maximum_balance": 1000000,
            "tier_credit_card_bonus_percent": 50,
            "tier_subscription_credit_monthly": 8,
            "tier_predecessor_name": "Preferred Rewards Platinum Honors",
        },
        {
            "tier_code": "PREMIER",
            "tier_name": "Premier",
            "tier_minimum_balance": 1000000,
            "tier_credit_card_bonus_percent": 75,
            "tier_subscription_credit_monthly": 15,
            "tier_predecessor_name": "Preferred Rewards Diamond Honors",
        },
    ],
    "program_benefits": [
        {
            "benefit_code": "CARD_REWARDS_BONUS",
            "benefit_name": "Eligible-card rewards bonus",
            "benefit_eligible_tiers": "All tiers",
            "benefit_limit_or_activation": "10% to 75% by tier",
            "benefit_description": "A tier-based bonus on eligible credit-card rewards.",
        },
        {
            "benefit_code": "CASH_BACK_DEALS",
            "benefit_name": "Cash-back deals",
            "benefit_eligible_tiers": "All tiers",
            "benefit_description": "Offers from participating national and local brands.",
        },
        {
            "benefit_code": "FRAUD_IDENTITY",
            "benefit_name": "Fraud and identity monitoring",
            "benefit_eligible_tiers": "All tiers",
            "benefit_description": "Publicly described monitoring and My Credit tools; activation may be required.",
        },
        {
            "benefit_code": "MORTGAGE_ORIGINATION",
            "benefit_name": "Mortgage origination fee reduction",
            "benefit_eligible_tiers": "Member and above",
            "benefit_limit_or_activation": "$100 shown for Member tier",
            "benefit_description": "Public rewards page presents a mortgage origination-fee reduction.",
        },
        {
            "benefit_code": "MAINTENANCE_FEE_WAIVER",
            "benefit_name": "Checking and savings maintenance-fee waivers",
            "benefit_eligible_tiers": "Preferred Plus and above",
            "benefit_description": "Subject to the product-specific schedule of fees and eligibility.",
        },
        {
            "benefit_code": "SUBSCRIPTION_CREDITS",
            "benefit_name": "Subscription credits",
            "benefit_eligible_tiers": "Preferred Honors; Premier",
            "benefit_limit_or_activation": "$8 or $15 monthly maximum by tier; enrollment and eligible debit-card payment required",
            "benefit_description": "Credits for selected streaming and news services.",
        },
        {
            "benefit_code": "LIFESTYLE",
            "benefit_name": "Lifestyle benefits",
            "benefit_eligible_tiers": "Preferred Honors; Premier",
            "benefit_description": "Curated offers and experiences across publicly listed lifestyle categories.",
        },
    ],
    "transition_predecessor_program": "Preferred Rewards®",
    "transition_automatic_enrollment": 1,
    "transition_customer_action_required": 0,
    "transition_business_variant_unchanged": 1,
    "transition_summary": (
        "BofA Rewards replaced the consumer Preferred Rewards program in May 2026. Preferred Rewards for "
        "Business remained in its existing program according to the transition announcement."
    ),
    **_provenance(
        REWARDS_PAGE,
        REWARDS_TRANSITION,
        "Eligibility, tiers, administration and benefits translated from the official rewards page and announcement.",
    ),
}


PREFERRED_REWARDS_CONTENT = {
    "program_catalog_code": "BOFA-PUBLIC-DEMO-PROGRAM-PREFERRED-REWARDS",
    "program_public_name": "Preferred Rewards®",
    "program_status": "Replaced",
    "program_category": "Relationship loyalty",
    "program_sponsor": "Bank of America",
    "program_market_country": "United States",
    "program_transition_effective_on": "2026-05-27",
    "program_participant_requirement": (
        "Before replacement, the public announcement says clients needed at least a $20,000 three-month "
        "combined average balance across qualifying Bank of America and Merrill accounts."
    ),
    "program_summary": (
        "Consumer relationship program launched in 2014 and replaced by BofA Rewards in May 2026; no exact "
        "retirement date is asserted because the public source says on or about May 26."
    ),
    "eligibility_checking_required": 1,
    "eligibility_program_minimum_balance": 20000,
    "eligibility_balance_measurement": "Three-month combined average qualifying balance.",
    "eligibility_note": "Historical public summary retained only to explain the real program transition.",
    "program_qualifying_assets": [
        {
            "asset_code": "LEGACY_BOFA_DEPOSITS",
            "asset_name": "Qualifying Bank of America deposit accounts",
            "asset_included": 1,
        },
        {
            "asset_code": "LEGACY_MERRILL",
            "asset_name": "Qualifying Merrill accounts",
            "asset_included": 1,
        },
    ],
    "program_tiers": [
        {
            "tier_code": "LEGACY_GOLD",
            "tier_name": "Gold",
            "tier_minimum_balance": 20000,
            "tier_maximum_balance": 50000,
            "tier_transition_target": "Preferred Plus",
        },
        {
            "tier_code": "LEGACY_PLATINUM",
            "tier_name": "Platinum",
            "tier_minimum_balance": 50000,
            "tier_maximum_balance": 100000,
            "tier_transition_target": "Preferred Plus",
        },
        {
            "tier_code": "LEGACY_PLATINUM_HONORS",
            "tier_name": "Platinum Honors",
            "tier_minimum_balance": 100000,
            "tier_maximum_balance": 1000000,
            "tier_transition_target": "Preferred Honors",
        },
        {
            "tier_code": "LEGACY_DIAMOND_HONORS",
            "tier_name": "Diamond Honors",
            "tier_minimum_balance": 1000000,
            "tier_transition_target": "Premier",
        },
    ],
    "transition_successor_program": "BofA Rewards™",
    "transition_automatic_enrollment": 1,
    "transition_customer_action_required": 0,
    "transition_business_variant_unchanged": 1,
    "transition_summary": (
        "Gold and Platinum mapped to Preferred Plus; Platinum Honors mapped to Preferred Honors; Diamond "
        "Honors mapped to Premier. Preferred Rewards for Business remained unchanged."
    ),
    **_provenance(
        REWARDS_TRANSITION,
        REWARDS_PAGE,
        "Historical record exists to preserve lineage into BofA Rewards; the 2014 launch year is captured in the note.",
    ),
}


DISCLOSURE_CONTENT = {
    "disclosure_catalog_code": "BOFA-PUBLIC-DEMO-DISCLOSURE-CCR-20261029",
    "disclosure_document_title": "Customized Cash Rewards public disclosure package — observed 2026-10-29",
    "disclosure_document_type": "Public evidence package",
    "disclosure_issuer": "Bank of America, N.A.",
    "disclosure_market_country": "United States",
    "disclosure_jurisdiction": "United States and eligible U.S. territories listed in the application conditions",
    "disclosure_language": "English (en_US)",
    "disclosure_document_status": "Observed current",
    "disclosure_is_demo_compilation": 1,
    "disclosure_public_scope_note": (
        "Ledger demo compilation that catalogs multiple official public artifacts. It is not represented as a "
        "single official bank disclosure or as legal advice."
    ),
    "disclosure_artifacts": [
        {
            "artifact_code": "PRODUCT_PAGE_HTML",
            "artifact_title": "Customized Cash Rewards product page",
            "artifact_format": "HTML",
            "artifact_url": PRODUCT_PAGE,
            "artifact_retrieved_on": OBSERVED_ON,
        },
        {
            "artifact_code": "OFFER_DISCLOSURE_PDF",
            "artifact_title": "Details of Rate, Fee and Other Cost Information and offer terms",
            "artifact_format": "PDF",
            "artifact_url": OFFER_DISCLOSURE,
            "artifact_retrieved_on": OBSERVED_ON,
            "artifact_page_count": 4,
            "artifact_source_identifier": "cId=4079158; poCd=4V; locale=en_US",
        },
        {
            "artifact_code": "CATEGORY_PAGE_HTML",
            "artifact_title": "Cash-back category choices and exclusions",
            "artifact_format": "HTML",
            "artifact_url": CATEGORY_PAGE,
            "artifact_retrieved_on": OBSERVED_ON,
        },
        {
            "artifact_code": "CARD_AGREEMENT_PDF",
            "artifact_title": "Bank of America Customized Cash Rewards credit-card agreement",
            "artifact_format": "PDF",
            "artifact_url": CARD_AGREEMENT,
            "artifact_retrieved_on": OBSERVED_ON,
            "artifact_page_count": 16,
        },
    ],
    "disclosure_topics": [
        {
            "topic_code": "RATE_FEE_SUMMARY",
            "topic_name": "Interest rates and fees",
            "topic_summary": "Purchase, transfer, cash-advance and penalty APRs plus transaction and penalty fees.",
            "topic_source_artifact_code": "OFFER_DISCLOSURE_PDF",
            "topic_location_reference": "Pages 1–2",
        },
        {
            "topic_code": "PAYMENT_INTEREST",
            "topic_name": "Paying interest and payment allocation",
            "topic_summary": "Grace period, transaction-date accrual and payment-allocation mechanics.",
            "topic_source_artifact_code": "OFFER_DISCLOSURE_PDF",
            "topic_location_reference": "Pages 1–2",
        },
        {
            "topic_code": "APPLICATION_CONDITIONS",
            "topic_name": "Application and residency conditions",
            "topic_summary": "Age, address, credit-report authorization and existing-card lookback conditions.",
            "topic_source_artifact_code": "OFFER_DISCLOSURE_PDF",
            "topic_location_reference": "Pages 2–3",
        },
        {
            "topic_code": "ONLINE_BONUS",
            "topic_name": "Online cash-rewards bonus",
            "topic_summary": "$200 after at least $1,000 of purchases in the first 90 days, subject to terms.",
            "topic_source_artifact_code": "OFFER_DISCLOSURE_PDF",
            "topic_location_reference": "Offer terms",
        },
        {
            "topic_code": "FIRST_YEAR_REWARD",
            "topic_name": "First-year additional cash rewards",
            "topic_summary": "Additional 3% in the selected category during the first year, with exclusions.",
            "topic_source_artifact_code": "OFFER_DISCLOSURE_PDF",
            "topic_location_reference": "Rewards offer terms",
        },
        {
            "topic_code": "STANDARD_REWARDS",
            "topic_name": "Standard cash-rewards earning",
            "topic_summary": "1% base, 2% grocery/wholesale, 3% selected category and shared quarterly cap.",
            "topic_source_artifact_code": "OFFER_DISCLOSURE_PDF",
            "topic_location_reference": "Program information",
        },
        {
            "topic_code": "REDEMPTION",
            "topic_name": "Cash-rewards redemption",
            "topic_summary": "Statement, deposit, Merrill, checkout, 529 and check redemption paths.",
            "topic_source_artifact_code": "PRODUCT_PAGE_HTML",
            "topic_location_reference": "Rewards / Redeem",
        },
        {
            "topic_code": "CATEGORY_EXCLUSIONS",
            "topic_name": "Category qualification and exclusions",
            "topic_summary": "Merchant-category qualification, online-purchase rules and excluded transactions.",
            "topic_source_artifact_code": "CATEGORY_PAGE_HTML",
            "topic_location_reference": "Category details",
        },
        {
            "topic_code": "ACCOUNT_AGREEMENT",
            "topic_name": "Account agreement",
            "topic_summary": "Broader account terms, including applicable military-lending and arbitration sections.",
            "topic_source_artifact_code": "CARD_AGREEMENT_PDF",
            "topic_location_reference": "Complete agreement",
        },
    ],
    "eligibility_minimum_age_standard": 18,
    "eligibility_minimum_age_puerto_rico": 21,
    "eligibility_residencies": (
        "50 United States, Washington D.C., APO/FPO/DPO, Guam, Puerto Rico, Northern Mariana Islands, "
        "American Samoa and U.S. Virgin Islands."
    ),
    "eligibility_existing_card_lookback_months": 24,
    "eligibility_credit_report_authorized": 1,
    "eligibility_authorized_user_note": (
        "The public conditions describe identity and consent information required to request an authorized user; "
        "the catalog stores no such personal information."
    ),
    **_provenance(
        OFFER_DISCLOSURE,
        PRODUCT_PAGE,
        "Catalog package separates source artifacts from searchable topics and leaves internal record controls blank.",
    ),
}


OBJECTS = (
    {
        "key": "product",
        "type": PRODUCT_TYPE,
        "name": "Bank of America® Customized Cash Rewards Credit Card",
        "content": PRODUCT_CONTENT,
        "audiences": ("prospect", "cardholder"),
        "capabilities": ("card_product_management", "loyalty_rewards"),
    },
    {
        "key": "offer",
        "type": OFFER_TYPE,
        "name": "Customized Cash Rewards online acquisition offer — observed 2026-10-29",
        "content": OFFER_CONTENT,
        "audiences": ("prospect",),
        "capabilities": ("acquisition_marketing",),
    },
    {
        "key": "pricing",
        "type": PRICING_TYPE,
        "name": "Customized Cash Rewards rates and fees — observed 2026-10-29",
        "content": PRICING_CONTENT,
        "audiences": ("prospect", "cardholder"),
        "capabilities": ("consumer_card_pricing",),
    },
    {
        "key": "bofa_rewards",
        "type": PROGRAM_TYPE,
        "name": "BofA Rewards™",
        "content": BOFA_REWARDS_CONTENT,
        "audiences": ("relationship_client", "eligible_checking_client"),
        "capabilities": ("loyalty_rewards",),
    },
    {
        "key": "preferred_rewards",
        "type": PROGRAM_TYPE,
        "name": "Preferred Rewards®",
        "content": PREFERRED_REWARDS_CONTENT,
        "audiences": ("relationship_client",),
        "capabilities": ("loyalty_rewards",),
    },
    {
        "key": "disclosure",
        "type": DISCLOSURE_TYPE,
        "name": "Customized Cash Rewards public disclosure package — observed 2026-10-29",
        "content": DISCLOSURE_CONTENT,
        "audiences": ("prospect", "cardholder"),
        "capabilities": ("disclosure_management",),
    },
)


def _relationship_fields(extra=()):
    return (
        _field("relationship_record_code", "Relationship record code"),
        _field(
            "relationship_applicability_status",
            "Applicability status",
            "Select",
            options="Current\nHistorical\nPlanned",
        ),
        _field("relationship_jurisdiction", "Jurisdiction"),
        _field("relationship_channel", "Channel"),
        _field("relationship_observed_on", "Observed on", "Date"),
        _field("relationship_evidence_url", "Evidence URL", "Small Text"),
        _field("relationship_evidence_note", "Evidence note", "Long Text"),
        _field("relationship_internal_owner", "Internal owner"),
        _field("relationship_approval_reference", "Approval reference"),
        *extra,
    )


TRANSITION_RELATIONSHIP_FIELDS = (
    _field(
        "transition_method",
        "Transition method",
        "Select",
        options="Automatic enrollment\nCustomer opt-in\nManual migration\nOther",
    ),
    _field("transition_customer_action_required", "Customer action required", "Check"),
    _field("transition_tier_mapping", "Tier mapping", "JSON"),
    _field("transition_affected_scope", "Affected scope", "Long Text"),
    _field("transition_timing_note", "Timing note", "Long Text"),
    _field("transition_excluded_population", "Excluded population", "Long Text"),
)


LINK_DEFINITIONS = (
    {
        "code": "BofaPublicDemoOfferPromotesProduct",
        "name": "BofA public demo offer promotion",
        "forward": "Promotes",
        "inverse": "Promoted by",
        "source_kind": "Offer",
        "target_kind": "Product",
        "preset": "N:1",
        "fields": _relationship_fields(),
    },
    {
        "code": "BofaPublicDemoProductPricedBy",
        "name": "BofA public demo product pricing",
        "forward": "Priced by",
        "inverse": "Prices",
        "source_kind": "Product",
        "target_kind": "Pricing",
        "preset": "1:N",
        "fields": _relationship_fields(),
    },
    {
        "code": "BofaPublicDemoProductParticipatesInProgram",
        "name": "BofA public demo product rewards participation",
        "forward": "Participates in",
        "inverse": "Includes product",
        "source_kind": "Product",
        "target_kind": "Program",
        "preset": "N:N",
        "fields": _relationship_fields(),
    },
    {
        "code": "BofaPublicDemoDisclosureDisclosesProduct",
        "name": "BofA public demo product disclosure",
        "forward": "Discloses product",
        "inverse": "Disclosed by",
        "source_kind": "Disclosure",
        "target_kind": "Product",
        "preset": "N:1",
        "fields": _relationship_fields(),
    },
    {
        "code": "BofaPublicDemoDisclosureSubstantiatesOffer",
        "name": "BofA public demo offer substantiation",
        "forward": "Substantiates offer",
        "inverse": "Substantiated by",
        "source_kind": "Disclosure",
        "target_kind": "Offer",
        "preset": "N:1",
        "fields": _relationship_fields(),
    },
    {
        "code": "BofaPublicDemoDisclosureStatesPricing",
        "name": "BofA public demo disclosed pricing",
        "forward": "States pricing",
        "inverse": "Stated in",
        "source_kind": "Disclosure",
        "target_kind": "Pricing",
        "preset": "N:1",
        "fields": _relationship_fields(),
    },
    {
        "code": "BofaPublicDemoProgramSupersededBy",
        "name": "BofA public demo program supersession",
        "forward": "Superseded by",
        "inverse": "Supersedes",
        "source_kind": "Program",
        "target_kind": "Program",
        "preset": "1:1",
        "fields": _relationship_fields(TRANSITION_RELATIONSHIP_FIELDS),
    },
)


def _relationship_values(code, status, evidence_url, note, **extra):
    values = {
        "relationship_record_code": code,
        "relationship_applicability_status": status,
        "relationship_jurisdiction": "United States",
        "relationship_channel": "Public web",
        "relationship_observed_on": OBSERVED_ON,
        "relationship_evidence_url": evidence_url,
        "relationship_evidence_note": note,
    }
    values.update(extra)
    return values


CONNECTIONS = (
    {
        "definition": "BofaPublicDemoOfferPromotesProduct",
        "source": "offer",
        "target": "product",
        "values": _relationship_values(
            "BOFA-PUBLIC-DEMO-REL-OFFER-PRODUCT",
            "Current",
            PRODUCT_PAGE,
            "The public product page presents this online acquisition offer for this named card.",
        ),
    },
    {
        "definition": "BofaPublicDemoProductPricedBy",
        "source": "product",
        "target": "pricing",
        "values": _relationship_values(
            "BOFA-PUBLIC-DEMO-REL-PRODUCT-PRICING",
            "Current",
            OFFER_DISCLOSURE,
            "The dated pricing snapshot captures rates and fees disclosed for the named card offer.",
        ),
    },
    {
        "definition": "BofaPublicDemoProductParticipatesInProgram",
        "source": "product",
        "target": "bofa_rewards",
        "values": _relationship_values(
            "BOFA-PUBLIC-DEMO-REL-PRODUCT-REWARDS",
            "Current",
            PRODUCT_PAGE,
            "The public product page links eligible-card rewards to BofA Rewards.",
        ),
    },
    {
        "definition": "BofaPublicDemoDisclosureDisclosesProduct",
        "source": "disclosure",
        "target": "product",
        "values": _relationship_values(
            "BOFA-PUBLIC-DEMO-REL-DISCLOSURE-PRODUCT",
            "Current",
            OFFER_DISCLOSURE,
            "The evidence package catalogs public terms and product-program information for the named card.",
        ),
    },
    {
        "definition": "BofaPublicDemoDisclosureSubstantiatesOffer",
        "source": "disclosure",
        "target": "offer",
        "values": _relationship_values(
            "BOFA-PUBLIC-DEMO-REL-DISCLOSURE-OFFER",
            "Current",
            OFFER_DISCLOSURE,
            "Public offer terms substantiate qualification, exclusions, introductory APR and fee phases.",
        ),
    },
    {
        "definition": "BofaPublicDemoDisclosureStatesPricing",
        "source": "disclosure",
        "target": "pricing",
        "values": _relationship_values(
            "BOFA-PUBLIC-DEMO-REL-DISCLOSURE-PRICING",
            "Current",
            OFFER_DISCLOSURE,
            "The public disclosure is the primary evidence for the dated rates-and-fees snapshot.",
        ),
    },
    {
        "definition": "BofaPublicDemoProgramSupersededBy",
        "source": "preferred_rewards",
        "target": "bofa_rewards",
        "effective_from": "2026-05-27",
        "values": _relationship_values(
            "BOFA-PUBLIC-DEMO-REL-PROGRAM-TRANSITION",
            "Historical",
            REWARDS_TRANSITION,
            "Official announcement and footnote describe the consumer-program replacement and tier mapping.",
            transition_method="Automatic enrollment",
            transition_customer_action_required=0,
            transition_tier_mapping=json.dumps(
                {
                    "Gold": "Preferred Plus",
                    "Platinum": "Preferred Plus",
                    "Platinum Honors": "Preferred Honors",
                    "Diamond Honors": "Premier",
                },
                sort_keys=True,
            ),
            transition_affected_scope="Clients enrolled in the consumer Preferred Rewards program.",
            transition_timing_note=(
                "Announcement says Preferred Rewards would be replaced on May 27, while the footnote says "
                "on or about May 26; this edge uses the public replacement date and preserves the nuance here."
            ),
            transition_excluded_population="Preferred Rewards for Business remained in its current program.",
        ),
    },
)


LENS = {
    "label": "Consumer Cards — Acquisition & Rewards",
    "description": (
        "Public demo view spanning card prospects, cardholders and relationship-banking clients across the "
        "product, offer, pricing, program and disclosure catalog."
    ),
    "match_mode": "ANY",
    "audiences": ("prospect", "cardholder", "relationship_client"),
    "display_order": 10,
}


REQUIRED_DOCTYPES = (
    "BankObjectKind",
    "BankObjectType",
    "BankObjectTypeRevision",
    "BankClassificationScheme",
    "BankClassificationValue",
    "BankAudienceLens",
    "BankObjectNode",
    "BankObjectContentRevision",
    "BankLinkDefinition",
    "BankLinkDefinitionRevision",
)


def validate_manifest():
    """Validate static referential and schema invariants before touching a site."""

    errors = []
    type_codes = [item["code"] for item in OBJECT_TYPES]
    if len(type_codes) != len(set(type_codes)):
        errors.append("Object Type codes must be unique.")

    type_fields = {}
    type_repeatable = {}
    for specification in OBJECT_TYPES:
        seen_groups = set()
        seen_fields = set()
        repeatable = {}
        for group in specification["groups"]:
            group_key = group["database_name"]
            if group_key in seen_groups:
                errors.append(f"{specification['code']}: duplicate group {group_key}.")
            seen_groups.add(group_key)
            group_fields = set()
            for field in group["fields"]:
                field_key = field["field_key"]
                if field_key in seen_fields:
                    errors.append(
                        f"{specification['code']}: field key {field_key} is not globally unique."
                    )
                seen_fields.add(field_key)
                group_fields.add(field_key)
                if field["data_type"] in {"Select", "Link"} and not field.get("options"):
                    errors.append(f"{specification['code']}.{field_key}: options are required.")
            if group.get("repeatable"):
                repeatable[group_key] = group_fields
        type_fields[specification["code"]] = seen_fields
        type_repeatable[specification["code"]] = repeatable

    classification_keys = {item["key"] for item in CLASSIFICATION_VALUES}
    if len(classification_keys) != len(CLASSIFICATION_VALUES):
        errors.append("Classification manifest keys must be unique.")

    object_keys = {item["key"] for item in OBJECTS}
    if len(object_keys) != len(OBJECTS):
        errors.append("Object manifest keys must be unique.")
    for item in OBJECTS:
        if item["type"] not in type_fields:
            errors.append(f"{item['key']}: unknown Object Type {item['type']}.")
            continue
        allowed_fields = type_fields[item["type"]]
        repeatable = type_repeatable[item["type"]]
        for key, value in item["content"].items():
            if key in repeatable:
                if not isinstance(value, list):
                    errors.append(f"{item['key']}.{key}: repeatable content must be a list.")
                    continue
                for index, row in enumerate(value):
                    unknown = set(row) - repeatable[key]
                    if unknown:
                        errors.append(
                            f"{item['key']}.{key}[{index}]: unknown fields {sorted(unknown)}."
                        )
            elif key not in allowed_fields:
                errors.append(f"{item['key']}: unknown content field {key}.")
        for key in (*item["audiences"], *item["capabilities"]):
            if key not in classification_keys:
                errors.append(f"{item['key']}: unknown classification key {key}.")

    definition_codes = {item["code"] for item in LINK_DEFINITIONS}
    if len(definition_codes) != len(LINK_DEFINITIONS):
        errors.append("Relationship Definition codes must be unique.")
    for connection in CONNECTIONS:
        if connection["definition"] not in definition_codes:
            errors.append(f"Unknown Relationship Definition {connection['definition']}.")
        for endpoint in ("source", "target"):
            if connection[endpoint] not in object_keys:
                errors.append(
                    f"{connection['definition']}: unknown {endpoint} {connection[endpoint]}."
                )

    for audience in LENS["audiences"]:
        if audience not in classification_keys:
            errors.append(f"Lens references unknown audience {audience}.")

    if errors:
        raise ValueError("Invalid BofA demo manifest: " + " ".join(errors))

    published_field_count = sum(
        len(group["fields"])
        for specification in OBJECT_TYPES
        for group in specification["groups"]
    )
    return {
        "dataset_id": DATASET_ID,
        "dataset_version": DATASET_VERSION,
        "object_types": len(OBJECT_TYPES),
        "published_fields": published_field_count,
        "draft_only_fields": len(PRICING_DRAFT_GROUP["fields"]),
        "objects": len(OBJECTS),
        "classification_values": len(CLASSIFICATION_VALUES),
        "relationship_definitions": len(LINK_DEFINITIONS),
        "connections": len(CONNECTIONS),
        "lenses": 1,
    }


def preflight():
    """Read-only collision and capability check for the target site."""

    frappe.set_user("Administrator")
    stats = validate_manifest()
    missing_doctypes = [name for name in REQUIRED_DOCTYPES if not frappe.db.table_exists(name)]
    if missing_doctypes:
        frappe.throw("Missing required Ledger DocTypes: " + ", ".join(missing_doctypes))

    collisions = []
    disclosure = frappe.db.get_value(
        "BankObjectKind",
        "Disclosure",
        ("name", "kind_name", "enabled"),
        as_dict=True,
    )
    if disclosure and disclosure.kind_name != "Disclosure":
        collisions.append("Object Kind Disclosure has an unexpected label.")
    if not disclosure:
        same_label = frappe.db.get_value("BankObjectKind", {"kind_name": "Disclosure"}, "name")
        if same_label:
            collisions.append(f"Disclosure label is already used by Object Kind {same_label}.")

    for specification in OBJECT_TYPES:
        if not frappe.db.exists("BankObjectType", specification["code"]):
            continue
        row = frappe.db.get_value(
            "BankObjectType",
            specification["code"],
            ("object_kind", "type_name"),
            as_dict=True,
        )
        if row.object_kind != specification["kind"] or row.type_name != specification["name"]:
            collisions.append(
                f"Object Type {specification['code']} exists with a different identity."
            )

    for specification in CLASSIFICATION_VALUES:
        rows = frappe.get_all(
            "BankClassificationValue",
            filters={"value_code": specification["code"]},
            fields=["name", "scheme", "label", "description", "category", "state"],
        )
        if len(rows) > 1:
            collisions.append(f"Classification code {specification['code']} is duplicated.")
            continue
        if rows:
            row = rows[0]
            expected = (
                specification["scheme"],
                specification["label"],
                specification["description"],
                specification["category"],
            )
            actual = (row.scheme, row.label, row.description, row.category)
            if actual != expected or row.state == "Deprecated":
                collisions.append(
                    f"Classification {specification['code']} exists with incompatible metadata."
                )

    for specification in OBJECTS:
        rows = frappe.get_all(
            "BankObjectNode",
            filters={"object_type": specification["type"], "display_name": specification["name"]},
            pluck="name",
        )
        if len(rows) > 1:
            collisions.append(
                f"More than one object matches {specification['type']} / {specification['name']}."
            )

    for specification in LINK_DEFINITIONS:
        if not frappe.db.exists("BankLinkDefinition", specification["code"]):
            continue
        header = frappe.get_doc("BankLinkDefinition", specification["code"])
        if (
            header.link_name != specification["name"]
            or header.forward_label != specification["forward"]
            or header.inverse_label != specification["inverse"]
        ):
            collisions.append(
                f"Relationship Definition {specification['code']} has a different identity."
            )
            continue
        revision_name = header.current_revision or header.draft_revision
        definition = frappe.parse_json(
            frappe.db.get_value("BankLinkDefinitionRevision", revision_name, "definition_json") or "{}"
        )
        if set((definition.get("source") or {}).get("kinds") or []) != {
            specification["source_kind"]
        } or set((definition.get("target") or {}).get("kinds") or []) != {
            specification["target_kind"]
        }:
            collisions.append(
                f"Relationship Definition {specification['code']} has different endpoint Kinds."
            )

    lens_name = frappe.db.get_value("BankAudienceLens", {"label": LENS["label"]}, "name")
    if lens_name:
        lens = frappe.get_doc("BankAudienceLens", lens_name)
        if lens.description != LENS["description"] or lens.match_mode != LENS["match_mode"]:
            collisions.append(f"Lens {LENS['label']} exists with different semantics.")

    for specification, doctype, code_field, label_field in (
        (OBJECT_TYPES[3]["program_type"], "BankProgramType", "program_type_code", "program_type_name"),
        (OBJECT_TYPES[3]["program_owner"], "BankProgramOwner", "owner_code", "owner_name"),
    ):
        code, label = specification
        if frappe.db.exists(doctype, code):
            existing_label = frappe.db.get_value(doctype, code, label_field)
            if existing_label != label:
                collisions.append(f"{doctype} {code} exists with label {existing_label!r}.")

    if collisions:
        frappe.throw("BofA public demo preflight collisions: " + " ".join(collisions))

    return {
        "ok": True,
        **stats,
        "disclosure_kind_exists": bool(disclosure),
        "existing_object_types": sum(
            bool(frappe.db.exists("BankObjectType", item["code"])) for item in OBJECT_TYPES
        ),
        "existing_objects": sum(
            bool(
                frappe.db.exists(
                    "BankObjectNode",
                    {"object_type": item["type"], "display_name": item["name"]},
                )
            )
            for item in OBJECTS
        ),
        "existing_relationship_definitions": sum(
            bool(frappe.db.exists("BankLinkDefinition", item["code"]))
            for item in LINK_DEFINITIONS
        ),
    }


def _mark(report, category, value):
    report[category].append(value)


def _ensure_disclosure_kind(report):
    if frappe.db.exists("BankObjectKind", "Disclosure"):
        _mark(report, "reused", "kind:Disclosure")
        return "Disclosure"
    object_kind_api.create_object_kind(
        "Disclosure",
        "Disclosure",
        description="Governed public and internal disclosure metadata packages.",
        enabled=1,
    )
    _mark(report, "created", "kind:Disclosure")
    return "Disclosure"


def _ensure_reference(doctype, code_field, label_field, code, label, report):
    if frappe.db.exists(doctype, code):
        _mark(report, "reused", f"{doctype}:{code}")
        return code
    frappe.get_doc(
        {
            "doctype": doctype,
            code_field: code,
            label_field: label,
            "enabled": 1,
        }
    ).insert(ignore_permissions=True)
    _mark(report, "created", f"{doctype}:{code}")
    return code


def _create_program_object_type(specification, report):
    program_type = _ensure_reference(
        "BankProgramType",
        "program_type_code",
        "program_type_name",
        *specification["program_type"],
        report,
    )
    program_owner = _ensure_reference(
        "BankProgramOwner",
        "owner_code",
        "owner_name",
        *specification["program_owner"],
        report,
    )
    type_doc = frappe.get_doc(
        {
            "doctype": "BankObjectType",
            "type_code": specification["code"],
            "type_name": specification["name"],
            "object_kind": "Program",
            "enabled": 1,
            "schema_version": 0,
            "definition_state": "Draft",
            "version_policy": "Manual",
            "default_code_prefix": specification["prefix"],
            "program_type": program_type,
            "program_owner": program_owner,
        }
    ).insert(ignore_permissions=True)
    definition = object_type_api._default_definition(type_doc)
    revision = object_type_api._insert_revision(type_doc, definition, "Draft", 0)
    frappe.db.set_value(
        "BankObjectType",
        type_doc.name,
        {"draft_revision": revision.name, "definition_state": "Draft"},
        update_modified=False,
    )
    _mark(report, "created", f"object_type:{specification['code']}")


def _ensure_groups(current, groups, report):
    mutated = False
    for desired_group in groups:
        group = next(
            (
                item
                for item in current.get("groups") or []
                if item["database_name"] == desired_group["database_name"]
            ),
            None,
        )
        if not group:
            current = object_type_api.create_group(
                current["object_kind"],
                current["name"],
                current["audit"]["updated_at"],
                desired_group["friendly_name"],
                desired_group["database_name"],
                instructions=desired_group.get("instructions"),
                repeatable=desired_group.get("repeatable", False),
            )["data"]
            group = next(
                item
                for item in current["groups"]
                if item["database_name"] == desired_group["database_name"]
            )
            mutated = True
            _mark(
                report,
                "created",
                f"group:{current['name']}:{desired_group['database_name']}",
            )

        existing_fields = {field["field_key"] for field in group.get("fields") or []}
        for field in desired_group["fields"]:
            if field["field_key"] in existing_fields:
                continue
            current = object_type_api.create_field(
                current["object_kind"],
                current["name"],
                current["audit"]["updated_at"],
                group["group_id"],
                field["friendly_name"],
                field["field_key"],
                data_type=field["data_type"],
                options=field.get("options"),
                instructions=field.get("instructions"),
                required=field.get("required", False),
                unique_identifier=field.get("unique_identifier", False),
            )["data"]
            group = next(
                item
                for item in current["groups"]
                if item["database_name"] == desired_group["database_name"]
            )
            existing_fields.add(field["field_key"])
            mutated = True
            _mark(
                report,
                "created",
                f"field:{current['name']}:{field['field_key']}",
            )
    return current, mutated


def _ensure_classification_rules(current, report):
    mutated = False
    for display_order, scheme in enumerate(
        (AUDIENCE_SCHEME, BUSINESS_CAPABILITY_SCHEME), start=1
    ):
        rule = next(
            (
                item
                for item in current.get("classification_rules") or []
                if item.get("scheme") == scheme
            ),
            None,
        )
        if (
            rule
            and int(rule.get("minimum_count") or 0) == 0
            and rule.get("maximum_count") in (None, "")
            and rule.get("enabled", True) not in (False, 0)
        ):
            continue
        current = object_type_api.set_classification_rule(
            current["object_kind"],
            current["name"],
            current["audit"]["updated_at"],
            scheme,
            rule_id=rule.get("rule_id") if rule else None,
            minimum_count=0,
            maximum_count=None,
            display_order=display_order,
            enabled=1,
        )["data"]
        mutated = True
        _mark(report, "updated", f"classification_rule:{current['name']}:{scheme}")
    return current, mutated


def _ensure_object_type(specification, report):
    exists = frappe.db.exists("BankObjectType", specification["code"])
    if not exists:
        if specification["kind"] == "Program":
            _create_program_object_type(specification, report)
        else:
            object_type_api.create_object_type(
                specification["kind"],
                specification["code"],
                specification["name"],
                default_code_prefix=specification["prefix"],
                version_policy="Manual",
            )
            _mark(report, "created", f"object_type:{specification['code']}")
    else:
        _mark(report, "reused", f"object_type:{specification['code']}")

    type_doc = frappe.get_doc("BankObjectType", specification["code"])
    current = object_type_api.get_object_type(
        specification["kind"], specification["code"]
    )["data"]
    current, groups_changed = _ensure_groups(current, specification["groups"], report)
    current, rules_changed = _ensure_classification_rules(current, report)
    type_doc.reload()
    if not type_doc.published_revision or groups_changed or rules_changed:
        object_type_api.publish_object_type(
            specification["kind"],
            specification["code"],
            current["audit"]["updated_at"],
        )
        _mark(report, "updated", f"published_object_type:{specification['code']}")
    return specification["code"]


def _ensure_classification_value(specification, display_order, report):
    rows = frappe.get_all(
        "BankClassificationValue",
        filters={"value_code": specification["code"]},
        fields=["name", "state", "modified"],
    )
    if rows:
        row = rows[0]
        if row.state == "Draft":
            classification_api.activate_value(row.name, expected_modified=str(row.modified))
            _mark(report, "updated", f"classification:{specification['code']}:activated")
        else:
            _mark(report, "reused", f"classification:{specification['code']}")
        return row.name

    created = classification_api.save_value(
        specification["scheme"],
        specification["code"],
        specification["label"],
        description=specification["description"],
        category=specification["category"],
        display_order=display_order,
    )["data"]
    classification_api.activate_value(created["name"], expected_modified=created["modified"])
    _mark(report, "created", f"classification:{specification['code']}")
    return created["name"]


def _create_named_object(object_type, display_name):
    previous = frappe.flags.get(PUBLICATION_FLAG)
    frappe.flags[PUBLICATION_FLAG] = True
    try:
        return named_object_api.create_named_object(object_type, display_name)["data"]["node"]
    finally:
        frappe.flags[PUBLICATION_FLAG] = previous


def _desired_classifications(specification, classification_names):
    return {
        AUDIENCE_SCHEME: [classification_names[key] for key in specification["audiences"]],
        BUSINESS_CAPABILITY_SCHEME: [
            classification_names[key] for key in specification["capabilities"]
        ],
    }


def _active_classifications(node):
    revision = frappe.db.get_value("BankObjectNode", node, "current_content_revision")
    result = {AUDIENCE_SCHEME: set(), BUSINESS_CAPABILITY_SCHEME: set()}
    if not revision:
        return result
    for row in frappe.get_all(
        "BankClassificationAssignment",
        filters={"object_revision": revision},
        fields=["scheme", "value"],
    ):
        result.setdefault(row.scheme, set()).add(row.value)
    return result


def _ensure_object(specification, classification_names, report):
    rows = frappe.get_all(
        "BankObjectNode",
        filters={"object_type": specification["type"], "display_name": specification["name"]},
        pluck="name",
    )
    if rows:
        node = rows[0]
        _mark(report, "reused", f"object:{specification['key']}:{node}")
    else:
        node = _create_named_object(specification["type"], specification["name"])
        _mark(report, "created", f"object:{specification['key']}:{node}")

    desired = _desired_classifications(specification, classification_names)
    published_revision = frappe.db.get_value("BankObjectNode", node, "current_content_revision")
    if published_revision:
        published_content = frappe.parse_json(
            frappe.db.get_value(
                "BankObjectContentRevision", published_revision, "content_json"
            )
            or "{}"
        )
        catalog_key = next(key for key in specification["content"] if key.endswith("_catalog_code"))
        if (
            published_content.get("source_dataset_id") != DATASET_ID
            or published_content.get(catalog_key) != specification["content"][catalog_key]
        ):
            frappe.throw(
                f"Object {node} collides with the BofA demo identity but is not manifest-owned."
            )
        active = _active_classifications(node)
        if all(set(values) == active.get(scheme, set()) for scheme, values in desired.items()):
            return node

    content_api.save_content_draft(node, specification["content"])
    for scheme, values in desired.items():
        classification_api.set_object_classification_values(node, scheme, values)
    content_api.publish_content(node)
    _mark(report, "updated", f"published_object:{specification['key']}:{node}")
    return node


def _link_field_definition(field, display_order):
    return {
        "field_key": field["field_key"],
        "friendly_name": field["friendly_name"],
        "data_type": field["data_type"],
        "options": field.get("options"),
        "instructions": field.get("instructions"),
        "display_order": display_order,
        "enabled": True,
    }


def _ensure_link_definition(specification, report):
    code = specification["code"]
    if not frappe.db.exists("BankLinkDefinition", code):
        link_api.define_link(
            code,
            specification["name"],
            specification["forward"],
            specification["inverse"],
            source_kinds=[specification["source_kind"]],
            target_kinds=[specification["target_kind"]],
            preset=specification["preset"],
            fields=[
                _link_field_definition(field, index)
                for index, field in enumerate(specification["fields"], start=1)
            ],
            version_behavior="Reference",
            adoption_policy="Manual",
            cascade_allowed=0,
        )
        _mark(report, "created", f"relationship_definition:{code}")
    else:
        _mark(report, "reused", f"relationship_definition:{code}")

    header = frappe.get_doc("BankLinkDefinition", code)
    if not header.generated_doctype:
        link_api.publish_link_definition(code)
        _mark(report, "updated", f"published_relationship_definition:{code}")
    return code


def _physical_relationship_values(values):
    return {naming.physical_fieldname(key): value for key, value in values.items()}


def _normalize_comparable(value):
    if value is None:
        return None
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, (dict, list)):
        return json.dumps(value, sort_keys=True, separators=(",", ":"))
    if isinstance(value, str) and value.strip().startswith(("{", "[")):
        try:
            return json.dumps(json.loads(value), sort_keys=True, separators=(",", ":"))
        except (TypeError, ValueError):
            pass
    return str(value)


def _ensure_connection(specification, objects, report):
    definition = frappe.get_doc("BankLinkDefinition", specification["definition"])
    source = objects[specification["source"]]
    target = objects[specification["target"]]
    rows = frappe.get_all(
        definition.generated_doctype,
        filters={"source": source, "target": target},
        pluck="name",
    )
    if len(rows) > 1:
        frappe.throw(
            f"Multiple {definition.name} edges exist between {source} and {target}; refusing to guess."
        )

    physical_values = _physical_relationship_values(specification["values"])
    expected = {
        **physical_values,
        "effective_from": specification.get("effective_from"),
        "effective_to": specification.get("effective_to"),
    }
    if rows:
        edge = frappe.db.get_value(
            definition.generated_doctype,
            rows[0],
            ["name", *expected.keys()],
            as_dict=True,
        )
        mismatched = [
            key
            for key, value in expected.items()
            if _normalize_comparable(edge.get(key)) != _normalize_comparable(value)
        ]
        if mismatched:
            frappe.throw(
                f"Manifest-owned relationship {rows[0]} differs in {', '.join(mismatched)}."
            )
        _mark(report, "reused", f"connection:{specification['definition']}:{rows[0]}")
        return rows[0]

    values = dict(physical_values)
    if specification.get("effective_from"):
        values["effective_from"] = specification["effective_from"]
    if specification.get("effective_to"):
        values["effective_to"] = specification["effective_to"]
    created = link_api.create_link(
        definition.name,
        source,
        target,
        values=values,
    )["data"]["link"]
    _mark(report, "created", f"connection:{specification['definition']}:{created}")
    return created


def _lens_audiences(name):
    return [
        row.classification_value
        for row in frappe.get_all(
            "BankAudienceLensAudience",
            filters={"parent": name, "parenttype": "BankAudienceLens"},
            fields=["classification_value"],
            order_by="idx asc",
        )
    ]


def _ensure_lens(classification_names, report):
    audiences = [classification_names[key] for key in LENS["audiences"]]
    name = frappe.db.get_value("BankAudienceLens", {"label": LENS["label"]}, "name")
    if name:
        doc = frappe.get_doc("BankAudienceLens", name)
        if (
            doc.description != LENS["description"]
            or doc.match_mode != LENS["match_mode"]
            or not doc.enabled
            or _lens_audiences(name) != audiences
        ):
            frappe.throw(f"Lens {LENS['label']} exists but does not match the demo manifest.")
        _mark(report, "reused", f"lens:{name}")
        return name

    saved = metadata_governance.save_lens(
        LENS["label"],
        audiences,
        description=LENS["description"],
        match_mode=LENS["match_mode"],
        enabled=1,
        display_order=LENS["display_order"],
    )["data"]["name"]
    _mark(report, "created", f"lens:{saved}")
    return saved


def _ensure_pricing_draft(report):
    type_doc = frappe.get_doc("BankObjectType", PRICING_TYPE)
    if type_doc.draft_revision:
        current = object_type_api.get_object_type(
            "Pricing", PRICING_TYPE, definition="draft"
        )["data"]
    else:
        published = object_type_api.get_object_type(
            "Pricing", PRICING_TYPE, definition="published"
        )["data"]
        published_has_group = any(
            group["database_name"] == PRICING_DRAFT_GROUP["database_name"]
            for group in published.get("groups") or []
        )
        if published_has_group:
            current = object_type_api.update_object_type(
                "Pricing",
                PRICING_TYPE,
                published["audit"]["updated_at"],
                type_name=published["type_name"],
            )["data"]
            _mark(report, "updated", f"opened_pricing_draft:{PRICING_TYPE}")
        else:
            current = published

    current, mutated = _ensure_groups(current, (PRICING_DRAFT_GROUP,), report)
    if mutated:
        _mark(report, "updated", f"draft_extension:{PRICING_TYPE}")
    type_doc.reload()
    if not type_doc.draft_revision:
        frappe.throw("Pricing transition extension did not leave an open Draft revision.")
    return type_doc.draft_revision


def ensure():
    """Create the exact public demo dataset, leaving one intentional Type Draft."""

    frappe.set_user("Administrator")
    preflight_result = preflight()
    report = {
        "dataset_id": DATASET_ID,
        "dataset_version": DATASET_VERSION,
        "created": [],
        "updated": [],
        "reused": [],
    }

    _ensure_disclosure_kind(report)
    ensure_starter_schemes()

    classification_names = {}
    for display_order, specification in enumerate(CLASSIFICATION_VALUES, start=10):
        classification_names[specification["key"]] = _ensure_classification_value(
            specification, display_order, report
        )

    for specification in OBJECT_TYPES:
        _ensure_object_type(specification, report)

    objects = {}
    for specification in OBJECTS:
        objects[specification["key"]] = _ensure_object(
            specification, classification_names, report
        )

    for specification in LINK_DEFINITIONS:
        _ensure_link_definition(specification, report)
    for specification in CONNECTIONS:
        _ensure_connection(specification, objects, report)

    lens = _ensure_lens(classification_names, report)
    pricing_draft = _ensure_pricing_draft(report)

    report["lens"] = lens
    report["pricing_draft"] = pricing_draft
    report["manifest"] = preflight_result
    report["mutation_count"] = len(report["created"]) + len(report["updated"])
    report["created_count"] = len(report["created"])
    report["updated_count"] = len(report["updated"])
    report["reused_count"] = len(report["reused"])
    return report


def _manifest_group_fields(specification):
    return {
        group["database_name"]: {field["field_key"] for field in group["fields"]}
        for group in specification["groups"]
    }


def audit():
    """Read-only verification of publication, content, classifications, graph and Draft state."""

    frappe.set_user("Administrator")
    stats = validate_manifest()
    errors = []
    details = {
        "object_types": {},
        "objects": {},
        "relationship_definitions": {},
        "connections": {},
    }

    if not frappe.db.exists("BankObjectKind", "Disclosure"):
        errors.append("Disclosure Object Kind is missing.")

    for specification in OBJECT_TYPES:
        if not frappe.db.exists("BankObjectType", specification["code"]):
            errors.append(f"Object Type {specification['code']} is missing.")
            continue
        type_doc = frappe.get_doc("BankObjectType", specification["code"])
        if not type_doc.published_revision or not type_doc.generated_doctype:
            errors.append(f"Object Type {specification['code']} is not Published.")
            continue
        published = object_type_api.get_object_type(
            specification["kind"], specification["code"], definition="published"
        )["data"]
        actual_groups = {
            group["database_name"]: {field["field_key"] for field in group.get("fields") or []}
            for group in published.get("groups") or []
        }
        for group, fields in _manifest_group_fields(specification).items():
            if group not in actual_groups or not fields.issubset(actual_groups[group]):
                errors.append(f"Object Type {specification['code']} is missing {group} fields.")
        schemes = {
            rule.get("scheme")
            for rule in published.get("classification_rules") or []
            if rule.get("enabled", True)
        }
        if not {AUDIENCE_SCHEME, BUSINESS_CAPABILITY_SCHEME}.issubset(schemes):
            errors.append(f"Object Type {specification['code']} lacks both classification rules.")
        details["object_types"][specification["code"]] = {
            "kind": specification["kind"],
            "published_revision": type_doc.published_revision,
            "draft_revision": type_doc.draft_revision,
            "generated_doctype": type_doc.generated_doctype,
            "published_group_count": len(published.get("groups") or []),
            "published_field_count": sum(
                len(group.get("fields") or []) for group in published.get("groups") or []
            ),
        }

    pricing_doc = frappe.get_doc("BankObjectType", PRICING_TYPE)
    if not pricing_doc.draft_revision:
        errors.append("Pricing Object Type has no intentional transition Draft.")
    else:
        draft = object_type_api.get_object_type(
            "Pricing", PRICING_TYPE, definition="draft"
        )["data"]
        transition = next(
            (
                group
                for group in draft.get("groups") or []
                if group["database_name"] == PRICING_DRAFT_GROUP["database_name"]
            ),
            None,
        )
        expected_fields = {field["field_key"] for field in PRICING_DRAFT_GROUP["fields"]}
        actual_fields = {field["field_key"] for field in transition.get("fields") or []} if transition else set()
        if not expected_fields.issubset(actual_fields):
            errors.append("Pricing Draft is missing transition-control fields.")

    classification_names = {}
    for specification in CLASSIFICATION_VALUES:
        rows = frappe.get_all(
            "BankClassificationValue",
            filters={"value_code": specification["code"]},
            fields=["name", "state"],
        )
        if len(rows) != 1 or rows[0].state != "Active":
            errors.append(f"Classification {specification['code']} is not uniquely Active.")
        elif rows:
            classification_names[specification["key"]] = rows[0].name

    objects = {}
    for specification in OBJECTS:
        rows = frappe.get_all(
            "BankObjectNode",
            filters={"object_type": specification["type"], "display_name": specification["name"]},
            fields=["name", "current_content_revision", "type_revision"],
        )
        if len(rows) != 1 or not rows[0].current_content_revision:
            errors.append(f"Object {specification['key']} is missing or not Published.")
            continue
        row = rows[0]
        objects[specification["key"]] = row.name
        content = frappe.parse_json(
            frappe.db.get_value(
                "BankObjectContentRevision", row.current_content_revision, "content_json"
            )
            or "{}"
        )
        if content.get("source_dataset_id") != DATASET_ID:
            errors.append(f"Object {specification['key']} lacks the dataset ownership marker.")
        desired = _desired_classifications(specification, classification_names)
        active = _active_classifications(row.name)
        if any(set(values) != active.get(scheme, set()) for scheme, values in desired.items()):
            errors.append(f"Object {specification['key']} classifications do not match.")
        details["objects"][specification["key"]] = {
            "node": row.name,
            "type_revision": row.type_revision,
            "content_revision": row.current_content_revision,
            "audience_count": len(active.get(AUDIENCE_SCHEME, set())),
            "capability_count": len(active.get(BUSINESS_CAPABILITY_SCHEME, set())),
        }

    for specification in LINK_DEFINITIONS:
        if not frappe.db.exists("BankLinkDefinition", specification["code"]):
            errors.append(f"Relationship Definition {specification['code']} is missing.")
            continue
        header = frappe.get_doc("BankLinkDefinition", specification["code"])
        if not header.current_revision or not header.generated_doctype:
            errors.append(f"Relationship Definition {specification['code']} is not Published.")
        details["relationship_definitions"][specification["code"]] = {
            "published_revision": header.current_revision,
            "generated_doctype": header.generated_doctype,
        }

    if len(objects) == len(OBJECTS):
        for specification in CONNECTIONS:
            header = frappe.get_doc("BankLinkDefinition", specification["definition"])
            rows = frappe.get_all(
                header.generated_doctype,
                filters={
                    "source": objects[specification["source"]],
                    "target": objects[specification["target"]],
                },
                pluck="name",
            )
            if len(rows) != 1:
                errors.append(
                    f"Connection {specification['definition']} {specification['source']}→"
                    f"{specification['target']} is not unique."
                )
            else:
                details["connections"][
                    f"{specification['definition']}:{specification['source']}:{specification['target']}"
                ] = rows[0]

    lens_name = frappe.db.get_value("BankAudienceLens", {"label": LENS["label"]}, "name")
    if not lens_name:
        errors.append("Consumer Cards audience lens is missing.")
    elif classification_names:
        expected_audiences = [classification_names[key] for key in LENS["audiences"]]
        if _lens_audiences(lens_name) != expected_audiences:
            errors.append("Consumer Cards audience lens members do not match.")

    if errors:
        frappe.throw("BofA public demo audit failed: " + " ".join(errors))

    return {
        "ok": True,
        **stats,
        "lens": lens_name,
        "details": details,
    }


def cleanup_manifest():
    """Return removal scope and order. This function never deletes anything."""

    nodes = []
    for specification in OBJECTS:
        nodes.extend(
            frappe.get_all(
                "BankObjectNode",
                filters={
                    "object_type": specification["type"],
                    "display_name": specification["name"],
                },
                pluck="name",
            )
        )
    lens = frappe.db.get_value("BankAudienceLens", {"label": LENS["label"]}, "name")
    return {
        "dataset_id": DATASET_ID,
        "destructive": False,
        "note": "Removal requires separate approval and must re-check both this manifest and source_dataset_id.",
        "order": [
            "relationship_edges",
            "audience_lens",
            "classification_assignments_and_object_revisions",
            "named_objects",
            "relationship_definitions_and_generated_schemas",
            "object_types_and_generated_schemas",
            "unused_classification_values",
            "unused_program_references",
            "Disclosure Object Kind only if this fixture created it and no other records use it",
        ],
        "object_types": [item["code"] for item in OBJECT_TYPES],
        "objects": nodes,
        "object_descriptors": [
            {"object_type": item["type"], "display_name": item["name"]} for item in OBJECTS
        ],
        "classification_value_codes": [item["code"] for item in CLASSIFICATION_VALUES],
        "relationship_definitions": [item["code"] for item in LINK_DEFINITIONS],
        "lens": lens or LENS["label"],
        "program_references": [
            OBJECT_TYPES[3]["program_type"][0],
            OBJECT_TYPES[3]["program_owner"][0],
        ],
        "kind": "Disclosure",
    }
