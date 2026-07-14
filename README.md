# Power Rangers — Farm to Vendor Marketplace

A full-stack web app based on the BCSE355L Cloud Architecture Design project
documentation: a digital marketplace that connects farmers directly with
street food vendors, removing middlemen and enabling transparent, fair-priced
trade.

This is a runnable local implementation of the system described in the
report — the same modules (auth, product listings, orders, notifications,
analytics) rebuilt as a working Node.js/Express + vanilla JS app, so you can
run it immediately without any AWS account. The `README` at the bottom notes
how each part maps to the AWS services from the original design if you want
to deploy it there later.

## Stack

- **Backend:** Node.js + Express, JWT auth (bcrypt password hashing), a
  lightweight JSON file datastore (`lowdb`) so there's zero database setup.
- **Frontend:** Plain HTML/CSS/JS (no build step) — a landing page plus
  separate Farmer and Vendor dashboards, served as static files by Express.

## Project structure

```
power-rangers/
├── backend/
│   ├── server.js            Express app entry point
│   ├── db.js                 JSON datastore setup
│   ├── data/db.json           Your data lives here (auto-created)
│   ├── middleware/auth.js     JWT auth + role guards
│   └── routes/
│       ├── auth.js            signup / login
│       ├── products.js        listings CRUD + marketplace search
│       ├── orders.js          checkout, order status updates
│       └── analytics.js       dashboard stats + notifications
└── frontend/
    ├── index.html              Landing page + login/signup modal
    ├── farmer.html + js/farmer.js   Farmer dashboard
    ├── vendor.html + js/vendor.js   Vendor dashboard (marketplace + cart)
    ├── css/style.css            Shared design system ("Harvest Ledger")
    └── js/api.js                Shared fetch/auth/toast helpers
```

## Run it

```bash
cd backend
npm install
npm start
```

Then open **http://localhost:4000** in your browser. The server serves both
the API (`/api/...`) and the frontend from the same port, so there's nothing
else to configure.

To change the port: `PORT=5000 npm start`.

## Try it out

1. Open the site and click **"I'm a farmer"** to sign up as a farmer.
2. From the farmer dashboard, add a couple of listings (name, price, stock,
   location).
3. Open a new incognito window (or log out) and sign up as a vendor.
4. Search the marketplace, add items to your cart, and place an order.
5. Switch back to the farmer account — you'll see the order and a
   notification, and can move it through **Pending → Accepted → Shipped →
   Completed**.
6. Check the **Analytics** tab on both sides for demand/spend breakdowns.

## How this maps to the original AWS architecture

| In this build | In the project's AWS design |
|---|---|
| JWT auth + bcrypt | Amazon Cognito |
| Express REST API | API Gateway + Lambda |
| `lowdb` JSON store | RDS (MySQL) / DynamoDB |
| (not implemented — add multer + S3 SDK) | S3 for product images |
| In-app notifications table | Amazon SNS / SES |
| Analytics endpoint + bar charts | AWS QuickSight |
| Static frontend served by Express | S3 + CloudFront |

Swapping the datastore for real RDS/DynamoDB and wiring Cognito would carry
this straight into the AWS deployment described in the report — the API
shape and frontend wouldn't need to change.

## Notes

- Data is stored in `backend/data/db.json`. Delete that file (or empty its
  arrays) to reset everything.
- This is a development setup — for a real deployment, move the JWT secret
  to an environment variable, add HTTPS, and swap the JSON store for a real
  database.
