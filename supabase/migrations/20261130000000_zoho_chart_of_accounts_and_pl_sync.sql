-- Migration: 20261130000000_zoho_chart_of_accounts_and_pl_sync.sql
-- Description: Creates official chart_of_accounts table and populates all accounts from client's Zoho Books export.
-- Also populates all expense categories into expense_categories for complete parity.

CREATE TABLE IF NOT EXISTS public.chart_of_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zoho_id text,
  account_name text NOT NULL UNIQUE,
  account_code text,
  account_type text NOT NULL, -- Expense, Cost Of Goods Sold, Asset, Liability, Equity, Bank, Cash, etc.
  description text,
  account_number text,
  currency text DEFAULT 'INR',
  status text DEFAULT 'Active',
  parent_account text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;

-- Read policy: Anyone authenticated can view chart of accounts
CREATE POLICY "Allow authenticated read on chart_of_accounts"
  ON public.chart_of_accounts
  FOR SELECT
  TO authenticated
  USING (true);

-- Insert or update all accounts from Zoho Books export
INSERT INTO public.chart_of_accounts (account_name, account_type, description, account_number, status, currency, parent_account)
VALUES
  ('Drawings', 'Equity', 'The money withdrawn from a business by its owner can be tracked with this account.', NULL, 'Active', 'INR', NULL),
  ('Rent Expense', 'Expense', 'The rent paid for your office or any space related to your business can be recorded as a rental expense.', NULL, 'Active', 'INR', NULL),
  ('Postal charges', 'Expense', 'Your expenses on ground mails, shipping and air mails can be recorded under the postage account.', NULL, 'Active', 'INR', NULL),
  ('Bad Debt', 'Expense', 'Any amount which is lost and is unrecoverable is recorded into the bad debt account.', NULL, 'Active', 'INR', NULL),
  ('Printing and Stationery Expense', 'Expense', 'Expenses incurred by the organization towards printing and stationery.', NULL, 'Active', 'INR', NULL),
  ('Salaries and Employee Wages Expense', 'Expense', 'Salaries for your employees and the wages paid to workers are recorded under the salaries and wages account.', NULL, 'Active', 'INR', NULL),
  ('Food Expense', 'Expense', 'Expenses on food and entertainment are recorded into this account.', NULL, 'Active', 'INR', NULL),
  ('Depreciation Expense', 'Expense', 'Any depreciation in value of your assets can be captured as a depreciation expense.', NULL, 'Active', 'INR', NULL),
  ('Consultant Expense', 'Expense', 'Charges for availing the services of a consultant is recorded as a consultant expenses.', NULL, 'Active', 'INR', NULL),
  ('Repairs Expense', 'Expense', 'The costs involved in maintenance and repair of assets is recorded under this account.', NULL, 'Active', 'INR', NULL),
  ('Other Expenses', 'Expense', 'Any minor expense on activities unrelated to primary business operations is recorded under the other expense account.', NULL, 'Active', 'INR', NULL),
  ('Office Expenses', 'Expense', 'Any minor expense on activities unrelated to primary business operations is recorded under the other expense account.', NULL, 'Active', 'INR', NULL),
  ('Petty Cash', 'Cash', 'Small amount of cash used to pay minor or casual expenses.', NULL, 'Active', 'INR', NULL),
  ('Lodging & Unloading Charges', 'Expense', 'Any expense related to putting up at motels etc while on business travel can be entered here.', NULL, 'Active', 'INR', NULL),
  ('Cost of Goods Sold', 'Cost Of Goods Sold', 'An expense account which tracks the value of the goods sold.', NULL, 'Active', 'INR', NULL),
  ('Employee Advance', 'Other Current Asset', 'Money paid out to an employee in advance can be tracked here till it is repaid or settled.', NULL, 'Active', 'INR', NULL),
  ('Employee Reimbursements', 'Other Current Liability', 'This account can be used to track the reimbursements that are due to be paid out to employees.', NULL, 'Active', 'INR', NULL),
  ('Uncategorized', 'Expense', 'This account can be used to temporarily track expenses that are yet to be identified and classified.', NULL, 'Active', 'INR', NULL),
  ('Opening Balance Adjustments', 'Other Current Liability', 'Holds difference in debits and credits entered during the opening balance.', NULL, 'Active', 'INR', NULL),
  ('Unearned Revenue', 'Other Current Liability', 'Liability account that reports amounts received in advance of providing goods or services.', NULL, 'Active', 'INR', NULL),
  ('Inventory Asset', 'Stock', 'Tracks the value of goods in your inventory.', NULL, 'Active', 'INR', NULL),
  ('Owner''s Equity', 'Equity', 'The owners rights to the assets of a company can be quantified in the owner''s equity account.', NULL, 'Active', 'INR', NULL),
  ('IT and Internet Expenses', 'Expense', 'Money spent on IT infrastructure and usage like internet connection, computer equipment, etc.', NULL, 'Active', 'INR', NULL),
  ('Accounts Receivable', 'Accounts Receivable', 'The money that customers owe you.', NULL, 'Active', 'INR', NULL),
  ('Furniture and Equipment', 'Fixed Asset', 'Purchases of furniture and equipment for office used for long period.', NULL, 'Active', 'INR', NULL),
  ('Advance Tax', 'Other Current Asset', 'Any tax which is paid in advance.', NULL, 'Active', 'INR', NULL),
  ('Accounts Payable', 'Accounts Payable', 'Money owed to suppliers and vendors.', NULL, 'Active', 'INR', NULL),
  ('Tax Payable', 'Other Current Liability', 'Amount owed to tax authority.', NULL, 'Active', 'INR', NULL),
  ('Retained Earnings', 'Equity', 'Earnings not distributed among shareholders.', NULL, 'Active', 'INR', NULL),
  ('Automobile Expense', 'Expense', 'Transportation related expenses like fuel charges and maintenance charges for automobiles.', NULL, 'Active', 'INR', NULL),
  ('Telephone Expense', 'Expense', 'Expenses on telephone, mobile and fax usage.', NULL, 'Active', 'INR', NULL),
  ('Exchange Gain or Loss', 'Other Expense', 'Gain or loss from conversion rate changes.', NULL, 'Active', 'INR', NULL),
  ('Credit Card Charges', 'Expense', 'Service fees and charges on credit card transactions.', NULL, 'Active', 'INR', NULL),
  ('Bank Fees and Charges', 'Expense', 'Any bank fees and maintenance charges.', NULL, 'Active', 'INR', NULL),
  ('Advertising Expenses', 'Expense', 'Expenses on promotional, marketing and advertising activities.', NULL, 'Active', 'INR', NULL),
  ('Purchase Discounts', 'Expense', 'Reductions vendor offers on purchases.', NULL, 'Active', 'INR', NULL),
  ('Prepaid Expenses', 'Other Current Asset', 'Amounts paid in advance while purchasing goods or services.', NULL, 'Active', 'INR', NULL),
  ('TDS Receivable', 'Other Current Asset', 'TDS deducted by clients on payments.', NULL, 'Active', 'INR', NULL),
  ('TDS Payable', 'Other Current Liability', 'TDS withheld from vendors/contractors to be remitted to government.', NULL, 'Active', 'INR', NULL),
  ('Mortgages', 'Non Current Liability', 'Tracks mortgage loan repayments.', NULL, 'Active', 'INR', NULL),
  ('Construction Loans', 'Non Current Liability', 'Tracks repayments for construction loans.', NULL, 'Active', 'INR', NULL),
  ('Investments', 'Equity', 'Equity account used to track invested capital.', NULL, 'Active', 'INR', NULL),
  ('Distributions', 'Equity', 'Tracks payments of dividends/distributions to shareholders.', NULL, 'Active', 'INR', NULL),
  ('Capital Stock', 'Equity', 'Capital introduced when business is operated through a company.', NULL, 'Active', 'INR', NULL),
  ('Raw Materials And Consumables', 'Expense', 'Amount spent on purchasing raw materials and consumables.', NULL, 'Active', 'INR', NULL),
  ('Merchandise', 'Expense', 'Amount spent on purchasing merchandise.', NULL, 'Active', 'INR', NULL),
  ('Transportation Expense', 'Expense', 'Amount spent on transporting goods or logistics services.', NULL, 'Active', 'INR', NULL),
  ('Depreciation And Amortisation', 'Expense', 'Depreciation of tangible and intangible assets.', NULL, 'Active', 'INR', NULL),
  ('Contract Assets', 'Expense', 'Amount received from customers while yet to complete rendering services.', NULL, 'Active', 'INR', NULL),
  ('Reverse Charge Tax Input but not due', 'Other Current Asset', 'Tax payable for reverse charge purchases.', NULL, 'Active', 'INR', NULL),
  ('Input IGST', 'Other Current Asset', 'Integrated GST Input tax credit.', NULL, 'Active', 'INR', 'Input Tax Credits'),
  ('Input CGST', 'Other Current Asset', 'Central GST Input tax credit.', NULL, 'Active', 'INR', 'Input Tax Credits'),
  ('Input SGST', 'Other Current Asset', 'State GST Input tax credit.', NULL, 'Active', 'INR', 'Input Tax Credits'),
  ('Brickweld Private Limited', 'Bank', 'Company primary corporate bank account.', '2052975909', 'Active', 'INR', NULL),
  ('Petrol Expenses', 'Expense', 'Fuel and petrol expenses for vehicles and site generators.', NULL, 'Active', 'INR', NULL),
  ('Director''s Loan Account', 'Other Current Liability', 'Loans received from or payable to directors.', NULL, 'Active', 'INR', NULL),
  ('Kodak- Petty Cash', 'Cash', 'Petty cash account for site and office.', NULL, 'Active', 'INR', NULL),
  ('Commission', 'Expense', 'Commission paid for agency or business origination.', NULL, 'Active', 'INR', NULL),
  ('Audit Fees', 'Expense', 'Professional fees paid for statutory audits and CA services.', NULL, 'Active', 'INR', NULL),
  ('Tax Paid Expense', 'Expense', 'Direct and indirect taxes paid as operating expenses.', NULL, 'Active', 'INR', NULL),
  ('loan received', 'Other Current Liability', 'Unsecured or secured loans received.', NULL, 'Active', 'INR', NULL)
ON CONFLICT (account_name) DO UPDATE SET
  account_type = EXCLUDED.account_type,
  description = COALESCE(EXCLUDED.description, chart_of_accounts.description),
  account_number = COALESCE(EXCLUDED.account_number, chart_of_accounts.account_number),
  updated_at = now();

-- Also ensure every expense/COGS account from Zoho is available in expense_categories
INSERT INTO public.expense_categories (name, active)
VALUES
  ('Advertising Expenses', true),
  ('Audit Fees', true),
  ('Automobile Expense', true),
  ('Bad Debt', true),
  ('Bank Fees and Charges', true),
  ('Commission', true),
  ('Consultant Expense', true),
  ('Depreciation Expense', true),
  ('Depreciation And Amortisation', true),
  ('Food Expense', true),
  ('Fuel/Mileage Expenses', true),
  ('IT and Internet Expenses', true),
  ('Lodging & Unloading Charges', true),
  ('Merchandise', true),
  ('Office Expenses', true),
  ('Other Expenses', true),
  ('Petrol Expenses', true),
  ('Postal charges', true),
  ('Printing and Stationery Expense', true),
  ('Purchase Discounts', true),
  ('Raw Materials And Consumables', true),
  ('Rent Expense', true),
  ('Repairs Expense', true),
  ('Salaries and Employee Wages Expense', true),
  ('Subcontractor', true),
  ('Tax Paid Expense', true),
  ('Telephone Expense', true),
  ('Transportation Expense', true),
  ('Travel Expense', true),
  ('Uncategorized', true)
ON CONFLICT (name) DO NOTHING;
