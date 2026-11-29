# Lead Management CRM — Backend API Documentation

A production-ready, scalable, and secure RESTful backend for a **Lead Management CRM** system built with Node.js, Express.js, MongoDB, and Mongoose (CommonJS).

---

## 1. Project Overview & Architecture

The system enables businesses to capture potential leads, monitor progress through a structured sales pipeline, assign leads to sales executives, schedule customer follow-ups, and visualize real-time business KPIs through aggregation pipelines.

The codebase adheres strictly to the **MVC (Model-View-Controller)** pattern:
- **Models (`src/models/`)**: Define Mongoose schemas, data validation rules, relationships, and performance indexes.
- **Controllers (`src/controllers/`)**: Encapsulate business logic, database queries, and response orchestration.
- **Routes (`src/routes/`)**: Map RESTful HTTP endpoints to controller handlers through validation middleware.
- **Validators (`src/validators/`)**: Provide robust request body, parameter, and query validation via `express-validator`.
- **Middleware (`src/middleware/`)**: Centralized error management and 404 route handling.
- **Utils (`src/utils/`)**: Standardized API response wrappers (`sendSuccess`, `sendError`).

---

## 2. Technology Stack

- **Runtime**: Node.js (v20+)
- **Framework**: Express.js (v4.21+)
- **Database**: MongoDB with Mongoose (v8.9+)
- **Validation**: express-validator (v7.2+)
- **Security**: Helmet HTTP header security, CORS configuration
- **Logging**: Morgan HTTP logger
- **Configuration**: dotenv
- **Testing**: Postman Collection (v2.1) & Automated Node test harness
- **Module Format**: JavaScript CommonJS (`require` / `module.exports`)

---

## 3. Directory Structure

```
backend/
├── data/                                # Local database runtime files (git-ignored)
├── src/
│   ├── config/
│   │   └── db.js                        # MongoDB connection & lifecycle management
│   ├── controllers/
│   │   ├── authController.js            # User registration, login, profile, logout
│   │   ├── leadController.js            # Lead CRUD, search, filter, pagination
│   │   ├── followUpController.js        # Follow-up creation, history, updates
│   │   ├── dashboardController.js       # Aggregation KPIs, pipeline metrics
│   │   └── salesExecutiveController.js  # Executive management & lead assignments
│   ├── models/
│   │   ├── User.js                      # User schema, password hashing, roles
│   │   ├── Lead.js                      # Lead schema, enums, text indexes
│   │   ├── FollowUp.js                  # Follow-up schema, enums, compound indexes
│   │   └── SalesExecutive.js            # Executive schema, unique email index
│   ├── routes/
│   │   ├── authRoutes.js                # /api/auth endpoints
│   │   ├── leadRoutes.js                # /api/leads endpoints
│   │   ├── followUpRoutes.js            # /api/followups endpoints
│   │   ├── dashboardRoutes.js           # /api/dashboard endpoints
│   │   └── salesExecutiveRoutes.js      # /api/sales-executives endpoints
│   ├── middleware/
│   │   ├── authMiddleware.js            # JWT verification & route protection
│   │   ├── errorMiddleware.js           # Centralized error handler (CastError, 11000, etc.)
│   │   └── notFoundMiddleware.js        # Standardized 404 handler
│   ├── validators/
│   │   ├── authValidator.js             # Express-validator rules for user registration/login
│   │   ├── leadValidator.js             # Express-validator rules for leads & executives
│   │   └── followUpValidator.js         # Express-validator rules for follow-ups
│   ├── utils/
│   │   └── responseHandler.js           # Uniform JSON response envelope
│   └── app.js                           # Express application configuration
├── .env                                 # Environment secrets (git-ignored)
├── .env.example                         # Template for environment configuration
├── .gitignore                           # Git ignore rules
├── Lead_Management_CRM_API.postman_collection.json # Exported Postman collection
├── package.json                         # Project dependencies and run scripts
├── POSTMAN_TESTING.md                   # Step-by-step Postman testing guide
└── server.js                            # Application entry point & server bootstrap
```

---

## 4. Database Schema Design

### A. Lead Model (`src/models/Lead.js`)

| Field | Type | Required | Constraints / Enums / Default |
| :--- | :--- | :--- | :--- |
| `customerName` | String | Yes | Trimmed, max 100 characters |
| `companyName` | String | No | Trimmed, max 150 characters |
| `email` | String | No | Lowercase, email format regex validated |
| `phoneNumber` | String | Yes | Trimmed, validated phone format |
| `leadSource` | String | Yes | Enum: `'Website'`, `'Referral'`, `'Social Media'`, `'LinkedIn'`, `'Cold Call'`, `'Email Campaign'`, `'Advertisement'`, `'Walk-in'`, `'Other'`. Default: `'Other'` |
| `interestedService` | String | No | Trimmed, e.g., 'Cloud Migration' |
| `leadStatus` | String | Yes | Enum: `'New'`, `'Contacted'`, `'Interested'`, `'Converted'`, `'Lost'`. Default: `'New'` |
| `assignedSalesExecutive` | ObjectId | No | References `SalesExecutive`, Default: `null` |
| `notes` | String | No | General remarks or customer context |
| `nextFollowUpDate` | Date | No | ISO 8601 Date |
| `createdAt` | Date | Auto | Mongoose timestamp |
| `updatedAt` | Date | Auto | Mongoose timestamp |

**Indexes**:
- Single-field indexes on: `customerName`, `companyName`, `phoneNumber`, `leadStatus`, `leadSource`, `assignedSalesExecutive`, `createdAt`, `nextFollowUpDate`.
- Text index `LeadTextIndex` on `customerName` (weight: 3), `companyName` (weight: 2), and `phoneNumber` (weight: 1).

---

### B. FollowUp Model (`src/models/FollowUp.js`)

| Field | Type | Required | Constraints / Enums / Default |
| :--- | :--- | :--- | :--- |
| `leadId` | ObjectId | Yes | References `Lead`, indexed |
| `followUpDate` | Date | Yes | ISO 8601 Date of interaction |
| `followUpType` | String | Yes | Enum: `'Phone Call'`, `'Email'`, `'Meeting'`, `'WhatsApp'`, `'Other'`. Default: `'Phone Call'` |
| `discussionNotes` | String | Yes | Trimmed, max 3000 characters |
| `followUpStatus` | String | Yes | Enum: `'Completed'`, `'Pending'`, `'Cancelled'`. Default: `'Pending'` |
| `nextFollowUpDate` | Date | No | Next scheduled interaction |
| `createdAt` | Date | Auto | Mongoose timestamp |
| `updatedAt` | Date | Auto | Mongoose timestamp |

**Indexes**:
- Compound index `{ leadId: 1, followUpDate: -1 }` for chronological lead history.
- Compound index `{ followUpStatus: 1, followUpDate: 1 }` for upcoming and overdue dashboard queries.

---

### C. SalesExecutive Model (`src/models/SalesExecutive.js`)

| Field | Type | Required | Constraints / Enums / Default |
| :--- | :--- | :--- | :--- |
| `name` | String | Yes | Trimmed, max 100 characters |
| `email` | String | Yes | Unique index, lowercase, email regex validated |
| `phoneNumber` | String | No | Contact number |
| `designation` | String | No | Default: `'Sales Executive'` |
| `isActive` | Boolean | Yes | Default: `true`, indexed |
| `createdAt` | Date | Auto | Mongoose timestamp |
| `updatedAt` | Date | Auto | Mongoose timestamp |

---

## 5. Environment Variables Setup

Create a `.env` file in the `backend/` root directory (refer to `.env.example`):

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/lead_management_crm
NODE_ENV=development
CLIENT_URL=http://localhost:5173
JWT_SECRET=your_jwt_secret_key_change_in_production
JWT_EXPIRES_IN=7d

# Initial Admin Credentials
ADMIN_NAME=System Administrator
ADMIN_EMAIL=admin@crmexample.com
ADMIN_PASSWORD=Admin@123456
```

---

## 6. Installation & Execution

### Prerequisites
- Node.js (v18.x or v20.x+)
- MongoDB Community Server or MongoDB Atlas connection string

### Step 1: Install Dependencies
```bash
cd backend
npm install
```

### Step 2: Start the Server
- **Development Mode** (with automatic reload via nodemon):
  ```bash
  npm run dev
  ```
- **Production Mode**:
  ```bash
  npm start
  ```

### Step 3: Setup First & Only ADMIN Account in Postman
Send a `POST` request to `http://localhost:5000/api/auth/setup-admin` with:
```json
{
  "name": "System Administrator",
  "email": "admin@crm.com",
  "password": "Admin@123456"
}
```

---

## 7. Standard API Response Structure

All endpoints return a uniform JSON envelope:

### Success Response (`200 OK`, `201 Created`):
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {},
  "meta": {
    "totalRecords": 100,
    "currentPage": 1,
    "totalPages": 10,
    "limit": 10,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

### Error Response (`400 Bad Request`, `404 Not Found`, `409 Conflict`, `500 Internal Error`):
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "customerName",
      "message": "Customer name is required"
    }
  ]
}
```

---

## 8. API Endpoint Documentation

### A. Health Check

#### `GET /api/health`
- **Description**: Returns the server status and current timestamp.
- **Success Response (200)**:
  ```json
  {
    "success": true,
    "message": "Server is healthy",
    "data": {
      "application": "Lead Management CRM Backend",
      "status": "UP",
      "environment": "development",
      "timestamp": "2026-11-25T11:05:46.000Z"
    }
  }
  ```

---

### B. Authentication & RBAC APIs

#### 0. Setup First & Only ADMIN Account
- **Method**: `POST`
- **URL**: `/api/auth/setup-admin`
- **Access**: Public (One-time execution; rejected with HTTP 409 once 1 admin exists in the system)
- **Request Body**:
  ```json
  {
    "name": "System Administrator",
    "email": "admin@crm.com",
    "password": "Admin@123456"
  }
  ```
- **Validation**:
  - `name`: Required, max 100 characters.
  - `email`: Required, valid email format.
  - `password`: Required, minimum 6 characters.
  - *Role*: Automatically hardcoded to `admin` on the backend (not accepted from body).
- **Success Response (201)**: Returns created admin user profile and signed JWT token.
- **Error Responses**:
  - `400 Bad Request`: Validation failure.
  - `409 Conflict`: Admin already exists in the system (or email already registered).

#### 1. Register User
- **Method**: `POST`
- **URL**: `/api/auth/register`
- **Request Body**:
  ```json
  {
    "name": "Alexander Pierce",
    "email": "alex.pierce@company.com",
    "password": "SecurePass123!",
    "role": "sales_executive"
  }
  ```
- **Validation**:
  - `name`: Required, max 100 characters.
  - `email`: Required, valid email format, unique.
  - `password`: Required, minimum 6 characters.
  - `role`: Optional, enum (`admin`, `manager`, `sales_executive`). Default: `sales_executive`.
- **Success Response (201)**: Returns user profile and signed JWT token.
- **Error Responses**:
  - `400 Bad Request`: Validation failure.
  - `409 Conflict`: Email already registered.

#### 2. Login User
- **Method**: `POST`
- **URL**: `/api/auth/login`
- **Request Body**:
  ```json
  {
    "email": "alex.pierce@company.com",
    "password": "SecurePass123!"
  }
  ```
- **Success Response (200)**: Returns user info and signed JWT token.
- **Error Response**:
  - `401 Unauthorized`: Invalid credentials or deactivated account.

#### 3. Get User Profile
- **Method**: `GET`
- **URL**: `/api/auth/profile`
- **Headers**: `Authorization: Bearer <token>`
- **Success Response (200)**: Returns logged-in user profile.
- **Error Response**:
  - `401 Unauthorized`: Missing or invalid Bearer token.

#### 4. Logout User
- **Method**: `POST`
- **URL**: `/api/auth/logout`
- **Success Response (200)**: Acknowledges client logout.

---

### C. Lead Management APIs

#### 1. Create Lead
- **Method**: `POST`
- **URL**: `/api/leads`
- **Request Body**:
  ```json
  {
    "customerName": "Michael Scott",
    "companyName": "Dunder Mifflin Paper Co",
    "email": "michael.scott@dundermifflin.com",
    "phoneNumber": "+1-570-555-0182",
    "leadSource": "Website",
    "interestedService": "Office Supply Cloud Portal",
    "leadStatus": "New",
    "assignedSalesExecutive": "6b06c10bb3b726c3e4ef80b2",
    "notes": "Interested in annual supply contract",
    "nextFollowUpDate": "2026-11-30T10:00:00.000Z"
  }
  ```
- **Validation**:
  - `customerName`: Required, max 100 characters.
  - `phoneNumber`: Required, valid phone number format.
  - `email`: Optional, must be valid email format if provided.
  - `leadSource`: Optional, must match allowed enum values.
  - `leadStatus`: Optional, must match allowed enum values.
  - `assignedSalesExecutive`: Optional, must be valid Mongo ID and exist in DB.
- **Success Response (201)**:
  ```json
  {
    "success": true,
    "message": "Lead created successfully",
    "data": {
      "_id": "6b06c10bb3b726c3e4ef80b7",
      "customerName": "Michael Scott",
      "companyName": "Dunder Mifflin Paper Co",
      "email": "michael.scott@dundermifflin.com",
      "phoneNumber": "+1-570-555-0182",
      "leadSource": "Website",
      "interestedService": "Office Supply Cloud Portal",
      "leadStatus": "New",
      "assignedSalesExecutive": {
        "_id": "6b06c10bb3b726c3e4ef80b2",
        "name": "Sarah Connor",
        "email": "sarah.connor@crmexample.com",
        "designation": "Senior Sales Executive",
        "isActive": true
      },
      "createdAt": "2026-11-25T11:05:47.000Z"
    }
  }
  ```

#### 2. Get All Leads
- **Method**: `GET`
- **URL**: `/api/leads`
- **Query Parameters**:
  - `page` (number, default: 1): Page number.
  - `limit` (number, default: 10): Items per page (max 100).
  - `search` (string): Searches customerName, companyName, or phoneNumber.
  - `status` or `leadStatus` (string): Filter by status (`New`, `Contacted`, `Interested`, `Converted`, `Lost`).
  - `source` or `leadSource` (string): Filter by source.
  - `executive` or `assignedSalesExecutive` (ObjectId): Filter by assigned executive.
  - `sortBy` (string, default: `createdAt`): Allowed: `createdAt`, `updatedAt`, `customerName`, `nextFollowUpDate`.
  - `sort` (string, default: `desc`): `asc` or `desc`.
- **Example**:
  ```
  GET /api/leads?page=1&limit=10&search=Michael&status=New&sort=desc
  ```
- **Success Response (200)**: Returns array of leads with `meta` pagination object.

#### 3. Get Single Lead by ID
- **Method**: `GET`
- **URL**: `/api/leads/:id`
- **Description**: Returns lead details and complete associated follow-up history sorted newest to oldest.
- **Success Response (200)**:
  ```json
  {
    "success": true,
    "message": "Lead details retrieved successfully",
    "data": {
      "_id": "6b06c10bb3b726c3e4ef80b7",
      "customerName": "Michael Scott",
      "followUpHistory": [
        {
          "_id": "6b06c10bb3b726c3e4ef80ba",
          "followUpDate": "2026-11-26T14:30:00.000Z",
          "followUpType": "Phone Call",
          "discussionNotes": "Discussed initial proposal.",
          "followUpStatus": "Completed"
        }
      ],
      "totalFollowUps": 1
    }
  }
  ```

#### 4. Update Lead
- **Method**: `PUT`
- **URL**: `/api/leads/:id`
- **Request Body**: Any editable lead field.
- **Success Response (200)**: Returns updated lead.

#### 5. Delete Lead
- **Method**: `DELETE`
- **URL**: `/api/leads/:id`
- **Description**: Safely deletes the lead and cascade-deletes all associated follow-up records.
- **Success Response (200)**:
  ```json
  {
    "success": true,
    "message": "Lead and associated follow-up history deleted successfully",
    "data": {
      "deletedLeadId": "6b06c10bb3b726c3e4ef80b7",
      "deletedFollowUpsCount": 2
    }
  }
  ```

---

### C. Follow-up Management APIs

#### 1. Create Follow-up
- **Method**: `POST`
- **URL**: `/api/followups`
- **Request Body**:
  ```json
  {
    "leadId": "6b06c10bb3b726c3e4ef80b7",
    "followUpDate": "2026-11-26T14:30:00.000Z",
    "followUpType": "Phone Call",
    "discussionNotes": "Client confirmed budget approval for Phase 1.",
    "followUpStatus": "Completed",
    "nextFollowUpDate": "2026-11-30T10:00:00.000Z"
  }
  ```
- **Validation**:
  - `leadId`: Required, must exist in DB.
  - `followUpDate`: Required, valid ISO 8601 date.
  - `followUpType`: Required enum (`Phone Call`, `Email`, `Meeting`, `WhatsApp`, `Other`).
  - `discussionNotes`: Required string.
- **Success Response (201)**: Returns created follow-up populated with lead details.

#### 2. Get Follow-ups for a Specific Lead
- **Method**: `GET`
- **URL**: `/api/followups/lead/:leadId`
- **Description**: Returns all follow-ups for a lead sorted newest to oldest.

#### 3. Get All Follow-ups
- **Method**: `GET`
- **URL**: `/api/followups`
- **Query Parameters**: `page`, `limit`, `status`, `leadId`, `date`, `startDate`, `endDate`.

#### 4. Update Follow-up
- **Method**: `PUT`
- **URL**: `/api/followups/:id`

#### 5. Delete Follow-up
- **Method**: `DELETE`
- **URL**: `/api/followups/:id`

---

### D. Sales Executive APIs

#### 1. Create Sales Executive
- **Method**: `POST`
- **URL**: `/api/sales-executives`
- **Request Body**:
  ```json
  {
    "name": "Sarah Connor",
    "email": "sarah.connor@crmexample.com",
    "phoneNumber": "+1-555-0199",
    "designation": "Senior Account Executive",
    "isActive": true
  }
  ```
- **Constraint**: `email` must be unique across executives.

#### 2. Get All Sales Executives
- **Method**: `GET`
- **URL**: `/api/sales-executives`
- **Query Parameters**:
  - `search`: Matches name or email (case-insensitive).
  - `isActive`: Filter by `true` or `false`.
- **Feature**: Uses MongoDB `$lookup` aggregation to compute `assignedLeadsCount` for each executive.

#### 3. Get Single Sales Executive
- **Method**: `GET`
- **URL**: `/api/sales-executives/:id`

#### 4. Update Sales Executive
- **Method**: `PUT`
- **URL**: `/api/sales-executives/:id`

#### 5. Delete or Deactivate Sales Executive
- **Method**: `DELETE`
- **URL**: `/api/sales-executives/:id`
- **Query Parameter**: `?deactivate=true`
- **Data Protection**: Prevents hard deleting an executive if assigned leads exist (`assignedLeadsCount > 0`). Advises deactivation (`?deactivate=true`) or reassigning leads first.

---

### E. Dashboard Analytics APIs

#### 1. Dashboard Summary
- **Method**: `GET`
- **URL**: `/api/dashboard/summary`
- **Metrics Computed**:
  - Total leads, breakdown by status (`newLeads`, `contactedLeads`, `interestedLeads`, `convertedLeads`, `lostLeads`).
  - **Conversion Percentage Formula**:
    $$\text{Conversion Percentage} = \frac{\text{Converted Leads}}{\text{Total Leads}} \times 100$$
    *(Safely handles zero total leads as 0.00%)*
  - `leadsCreatedToday` (start of today to now)
  - `leadsCreatedThisMonth` (start of month to now)
  - `upcomingFollowUps` (Pending follow-ups where `followUpDate >= now`)
  - `overdueFollowUps` (Pending follow-ups where `followUpDate < now`)

#### 2. Leads Grouped by Status
- **Method**: `GET`
- **URL**: `/api/dashboard/leads-by-status`
- **Description**: Uses MongoDB aggregation `$group` to calculate exact lead counts and percentage share for every pipeline stage.

#### 3. Recent Leads
- **Method**: `GET`
- **URL**: `/api/dashboard/recent-leads?limit=10`
- **Description**: Returns the latest leads with assigned executive details.

#### 4. Upcoming & Overdue Follow-ups
- **Method**: `GET`
- **URL**: `/api/dashboard/follow-ups`
- **Description**: Returns structured `{ upcomingCount, overdueCount, upcoming, overdue }` with populated lead details.

---

## 9. Error Handling Architecture

Centralized error handling middleware intercepts all errors:
- **`400 Bad Request`**: Validation errors from `express-validator` or invalid MongoDB ObjectIds (`CastError`).
- **`404 Not Found`**: Non-existent resource or unmapped endpoint.
- **`409 Conflict`**: MongoDB E11000 duplicate key constraint violation (e.g. duplicate executive email).
- **`500 Internal Server Error`**: Unexpected exceptions. Never reveals stack traces or internal server details in production (`NODE_ENV=production`).

---

## 10. Postman Testing Guide

A ready-to-import Postman Collection is included at:
`Lead_Management_CRM_API.postman_collection.json`

For instructions on running the collection and validating responses, see [POSTMAN_TESTING.md](file:///d:/Flareminds/backend/POSTMAN_TESTING.md).
