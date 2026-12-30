/**
 * Default seed data.
 *
 * Categories are always created, each with a monthly budget line. The income
 * rows are only for users who skip the statement upload.
 */

export const DEFAULT_CATEGORIES = [
  { name: 'Mortgage/Rent',                  color: '#1a6b3a', description: 'Mortgage, rent, HOA fees',              enabled: true,  is_system: false, sort_order: 0, recurring_kind: 'recurring' },
  { name: 'Fuel/Gas',                color: '#1a3a6b', description: 'Gas, fuel, tolls, parking',              enabled: true,  is_system: false, sort_order: 1  , recurring_kind: 'everyday' },
  { name: 'Food & Groceries',         color: '#b8860b', description: 'Supermarket & grocery spending',   enabled: true,  is_system: false, sort_order: 2  , recurring_kind: 'everyday' },
  { name: 'Dining & Restaurants',     color: '#c0530a', description: 'Eating out, coffee, takeout',      enabled: true,  is_system: false, sort_order: 3  , recurring_kind: 'everyday' },
  { name: 'Utilities',                color: '#4a1a6b', description: 'Electric, water, gas, internet',   enabled: true,  is_system: false, sort_order: 4  , recurring_kind: 'recurring' },
  { name: 'Health/Medical',                   color: '#8b1a1a', description: 'Doctor, prescriptions, gym, dental',     enabled: true,  is_system: false, sort_order: 5  , recurring_kind: 'neutral' },
  { name: 'Insurance',                color: '#5a3a0a', description: 'Car, home, life insurance',        enabled: true,  is_system: false, sort_order: 6  , recurring_kind: 'recurring' },
  { name: 'Streaming Services',       color: '#0f4a6b', description: 'Netflix, Spotify, Disney+, etc.',  enabled: true,  is_system: false, sort_order: 7  , recurring_kind: 'recurring' },
  { name: 'Subscriptions/Memberships',color: '#0f7090', description: 'Software, clubs, Amazon Prime',   enabled: true,  is_system: false, sort_order: 8  , recurring_kind: 'recurring' },
  { name: 'Personal Care',            color: '#6b4a1a', description: 'Clothing, haircuts, cosmetics',    enabled: true,  is_system: false, sort_order: 9  , recurring_kind: 'everyday' },
  { name: 'Home Maintenance',         color: '#3a6b1a', description: 'Repairs, lawn, cleaning, HOA',    enabled: true,  is_system: false, sort_order: 10 , recurring_kind: 'neutral' },
  { name: 'Entertainment',            color: '#6b1a5a', description: 'Movies, concerts, games, sports',  enabled: true,  is_system: false, sort_order: 11 , recurring_kind: 'everyday' },
  { name: 'Travel',                   color: '#1a5a6b', description: 'Flights, hotels, Airbnb',          enabled: true,  is_system: false, sort_order: 12 , recurring_kind: 'neutral' },
  { name: 'Gifts & Donations',        color: '#6b1a1a', description: 'Gifts, charity, tithing',         enabled: true,  is_system: false, sort_order: 13 , recurring_kind: 'neutral' },
  { name: 'Pet Expenses',             color: '#4a6b1a', description: 'Vet, food, grooming, supplies',    enabled: true,  is_system: false, sort_order: 14 , recurring_kind: 'neutral' },
  { name: 'Savings',                  color: '#2d6b1a', description: 'Emergency fund, retirement',       enabled: true,  is_system: false, sort_order: 15 , recurring_kind: 'neutral' },
  { name: 'Other/Unplanned',                    color: '#4a4a4a', description: 'Unplanned or miscellaneous expenses',                    enabled: true,  is_system: false, sort_order: 16 , recurring_kind: 'everyday' },
  { name: 'Clothing',            color: '#c06090', description: 'Clothing, shoes, accessories',         enabled: true,  is_system: false, sort_order: 17 , recurring_kind: 'everyday' },
  { name: 'Home Furnishings',    color: '#8b6914', description: 'Furniture, decor, appliances',            enabled: true,  is_system: false, sort_order: 18 , recurring_kind: 'everyday' },
  { name: 'Vehicle Payments',    color: '#2a5a8a', description: 'Car loan, lease payments',                enabled: true,  is_system: false, sort_order: 19 , recurring_kind: 'recurring' },
  { name: 'Vehicle Maintenance',       color: '#5a7a2a', description: 'Repairs, tires, oil changes, car wash',   enabled: true,  is_system: false, sort_order: 20 , recurring_kind: 'neutral' },
  { name: 'Vehicle Taxes/Registration', color: '#3a6a9a', description: 'Registration fees, property tax, tags', enabled: true,  is_system: false, sort_order: 21 , recurring_kind: 'neutral' },
  { name: 'Activities',                  color: '#9a3a7a', description: 'Sports, clubs, hobbies, recreation',     enabled: true,  is_system: false, sort_order: 22 , recurring_kind: 'neutral' },
  { name: 'School Expenses',             color: '#3a7a6a', description: 'Tuition, supplies, fees, uniforms',      enabled: true,  is_system: false, sort_order: 23 , recurring_kind: 'neutral' },
  // System category — excluded from all budget calculations
  { name: 'Transfers & Payments',     color: '#888888', description: 'Credit card payments, loan payments, inter-account transfers. Excluded from budget totals.', enabled: false, is_system: true, sort_order: 999 , recurring_kind: 'recurring' },
]

export const DEFAULT_INCOME = [
  { label: 'Primary Income', budgeted: 0, sort_order: 0 },
  { label: 'Other Income',   budgeted: 0, sort_order: 1 },
]
