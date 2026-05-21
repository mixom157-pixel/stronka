Premium E-Commerce Store — paste into Claude

Build a single self-contained web application called Premium Store.

This is a personal e-commerce website where only the store owner uploads products, manages inventory, and updates listings.

Customers can only:

browse products
search products
add to cart
save favorites
checkout

The store owner handles all product uploads manually later.

Important:

Do NOT generate fake products.

Do NOT add demo listings.

Do NOT populate the store with sample inventory.

Build only the full premium store UI with empty product placeholders and a production-ready structure.

Critical Rules

DO NOT:

generate fake products
generate stock images
generate fake reviews
create fake customer accounts
create fake sellers

This is not a marketplace.

There is only one store owner.

Think like a senior product designer building a premium direct-to-consumer store.

Design Style

Use a premium visual style similar to the existing project:

dark luxury UI
glassmorphism
soft gradients
cinematic lighting
premium typography
subtle animations

The experience should feel like:

Apple Inc. + Nike, Inc. + modern SaaS polish.

Layout

Responsive.

Desktop-first.

Max width: 1440px.

Structure
1. Navigation

Sticky top navigation.

Contains:

Left

Brand logo placeholder:

STORE
Center

Navigation:

Home
Shop
Categories
New Arrivals
About
Right

Actions:

Search
Cart
Favorites
Profile

Smooth hover animations.

2. Hero Section

Large cinematic landing section.

Heading:

Built For Better Shopping

Subtitle:

"Premium products. Clean experience. Fast checkout."

Buttons:

Shop Now
Explore Categories

Animated background.

3. Search + Filters

Premium search interface.

Include:

search bar
category filter
price filter
newest filter
featured filter

Leave data empty.

Only UI.

4. Product Grid

Build the full product grid layout.

DO NOT add products.

Instead show premium empty cards.

Each card should already support:

product image
product title
product price
favorite button
add to cart button

Show placeholder states.

Text:

"Products will appear here."

5. Product Detail Page Template

Create a reusable product page template.

Include:

image gallery
title
price
description
stock status
add to cart
buy now

Keep content empty.

Only structure.

6. Shopping Cart

Create full cart UI.

Default empty state:

"Your cart is empty."

Include:

subtotal
shipping
tax
checkout button

All values start at zero.

7. Wishlist

Empty favorites page.

Text:

"No saved products yet."

8. Admin Upload Panel

Create a hidden admin section for the store owner only.

This section should allow future product uploads.

Include:

upload image button
product title input
price input
category selector
inventory input
publish button

Do NOT connect backend yet.

Prepare UI only.

Components

Create reusable:

buttons
cards
modals
dropdowns
product tiles
notifications
tabs
drawers
Animations

Use:

fade-in
slide-up
card hover lift
button glow
smooth page transitions

Use:

cubic-bezier(0.22, 1, 0.36, 1)
State Architecture

Prepare for future products:

const storeState = {
  products: [],
  cart: [],
  favorites: [],
  filters: {},
  admin: {}
}
Storage

Use localStorage for:

cart
favorites
search history
UI preferences
Final Goal

The website should feel fully premium and production-ready even with zero products.

It should look like a real brand storefront waiting for inventory.