# Postman API Testing Plan — Lead Management CRM

This document provides a complete guide for testing the **Lead Management CRM Backend** using the provided Postman collection.

---

## 1. Quick Import

1. Open **Postman**.
2. Click **Import** (top left).
3. Select or drag-and-drop the file:
   ```
   backend/Lead_Management_CRM_API.postman_collection.json
   ```
4. The collection **`Lead Management CRM API`** will appear with all pre-configured endpoints and test scripts.

---

## 2. Collection Variables

The collection uses dynamic variables stored at the collection level:

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `baseUrl` | `http://localhost:5000` | The base URL of the running backend |
| `executiveId` | *(auto-populated)* | ID of the created sales executive |
| `leadId` | *(auto-populated)* | ID of the created lead |
| `followUpId` | *(auto-populated)* | ID of the created follow-up |
| `authToken` | *(auto-populated)* | JWT Bearer token captured upon Register or Login |

> [!NOTE]
> When you execute **Create Sales Executive**, **Create Lead**, or **Create Follow-up**, embedded Postman test scripts automatically capture the returned `_id` into these variables.

---

## 3. Recommended Execution Order

Execute the requests in the following sequence for seamless end-to-end testing:

### A. Health & Diagnostics
1. **`GET Health Check`** (`GET /api/health`): Verifies server is up and responsive.

### B. Authentication & RBAC User Management
1. **`0. Setup First & Only ADMIN Account`** (`POST /api/auth/setup-admin`): Sets up the first and only ADMIN (`admin@crm.com` / `Admin@123456`); saves `{{adminToken}}`. Returns `201 Created`. Sending again returns `409 Conflict`.
2. **`1. Register User`** (`POST /api/auth/register`): Public registration (strictly assigned `sales_executive`); saves `{{authToken}}`.
3. **`2. Duplicate Email Error`** (`POST /api/auth/register`): Tests duplicate email rejection; asserts `409 Conflict`.
4. **`3. Login User`** (`POST /api/auth/login`): Logs in with credentials; saves fresh `{{authToken}}`.
5. **`4. Get User Profile (Protected)`** (`GET /api/auth/profile`): Uses `Authorization: Bearer {{authToken}}` to fetch profile.
6. **`5. Logout User`** (`POST /api/auth/logout`): Logs out user.
7. **`6. Admin Login`** (`POST /api/auth/login`): Authenticates using Admin credentials (`admin@crm.com` / `Admin@123456`); saves `{{adminToken}}`.
8. **`7. Admin Create Manager Account`** (`POST /api/auth/users`): Admin creates a Manager; saves `{{managerUserId}}`.
9. **`8. Admin Create Sales Executive Account`** (`POST /api/auth/users`): Admin creates a dedicated Sales Executive.
10. **`9. List CRM Users`** (`GET /api/auth/users`): Admin lists all users; Managers can view team members but cannot see/manage Admins.
11. **`10. Admin Update User`** (`PUT /api/auth/users/{{managerUserId}}`): Admin updates role or status.

### C. Sales Executives
1. **`1. Create Sales Executive`** (`POST /api/sales-executives`): Creates Sarah Jenkins and saves `{{executiveId}}`.
2. **`2. Duplicate Email Error`** (`POST /api/sales-executives`): Attempts to create with same email; asserts `409 Conflict`.
3. **`3. Get All Sales Executives`** (`GET /api/sales-executives?search=Sarah`): Verifies search and `assignedLeadsCount`.
4. **`4. Get Sales Executive By ID`** (`GET /api/sales-executives/{{executiveId}}`): Retrieves executive details.
5. **`5. Update Sales Executive`** (`PUT /api/sales-executives/{{executiveId}}`): Updates designation.

### C. Leads
1. **`1. Create Lead`** (`POST /api/leads`): Creates Michael Scott assigned to `{{executiveId}}`; saves `{{leadId}}`.
2. **`2. Lead Validation Failure`** (`POST /api/leads`): Sends empty required fields; asserts `400 Bad Request` with field errors.
3. **`3. Get All Leads`** (`GET /api/leads?page=1&limit=10&search=Michael&status=New&sort=desc`): Verifies pagination metadata, multi-field regex search, status filter, and sorting.
4. **`4. Get Single Lead By ID`** (`GET /api/leads/{{leadId}}`): Retrieves lead and related follow-up history array.
5. **`5. Update Lead`** (`PUT /api/leads/{{leadId}}`): Updates status to `Interested`.

### D. Follow-ups
1. **`1. Create Follow-up`** (`POST /api/followups`): Creates follow-up for `{{leadId}}`; saves `{{followUpId}}`.
2. **`2. Get Follow-ups for a Specific Lead`** (`GET /api/followups/lead/{{leadId}}`): Retrieves chronological follow-up history.
3. **`3. Get All Follow-ups`** (`GET /api/followups?page=1&limit=10&status=Completed`): Tests pagination and status filtering.
4. **`4. Update Follow-up`** (`PUT /api/followups/{{followUpId}}`): Updates discussion notes and status.
5. **`5. Delete Follow-up`** (`DELETE /api/followups/{{followUpId}}`): Deletes the follow-up record.

### E. Dashboard Analytics
1. **`1. Get Dashboard Summary KPIs`** (`GET /api/dashboard/summary`): Verifies total leads, status breakdown, safe conversion percentage calculation, and follow-up counts.
2. **`2. Get Leads Grouped by Status`** (`GET /api/dashboard/leads-by-status`): Tests MongoDB `$group` aggregation pipeline.
3. **`3. Get Recent Leads`** (`GET /api/dashboard/recent-leads?limit=5`): Fetches latest leads.
4. **`4. Get Upcoming & Overdue Follow-ups`** (`GET /api/dashboard/follow-ups`): Returns upcoming and overdue follow-up lists.

### F. Deletion Integrity & Error Scenarios
1. **`6. Delete Lead (Cascades to Follow-ups)`** (`DELETE /api/leads/{{leadId}}`): Deletes lead and cascade-deletes remaining follow-ups.
2. **`6. Deactivate Sales Executive`** (`DELETE /api/sales-executives/{{executiveId}}?deactivate=true`): Deactivates executive safely.
3. **`1. Invalid MongoDB ObjectId`** (`GET /api/leads/not-a-valid-object-id`): Asserts `400 Bad Request`.
4. **`2. Non-existent Route`** (`GET /api/undefined-endpoint-test`): Asserts `404 Not Found`.

---

## 4. Expected Response Codes Summary

| Status Code | Description | Scenario |
| :--- | :--- | :--- |
| `200 OK` | Request succeeded | Standard queries, updates, and deletes |
| `201 Created` | Resource created | Successful `POST` to `/api/leads`, `/api/sales-executives`, etc. |
| `400 Bad Request` | Client validation failed | Missing required fields, invalid phone, malformed ObjectId |
| `404 Not Found` | Resource not found | Route not registered or document not in database |
| `409 Conflict` | Unique constraint violated | Duplicate executive email |
| `500 Internal Error` | Unexpected server fault | Sanitized message without leaking stack traces |
