const express = require('express');
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;

// middleware
app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASSWORD}@cluster0.5cco7jl.mongodb.net/?appName=Cluster0`;
const client = new MongoClient(uri, {
    serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true }
});

async function run() {
    try {
        await client.connect();
        console.log("MongoDB connected successfully");

        const db = client.db("assetVerse");
        const allAssetCollection = db.collection("allAsset");
        const usersCollection = db.collection("users");
        const requestsCollection = db.collection("requestAsset");
        const assignedAssetsCollection = db.collection("assignedAssets");
        const employeeAffiliationsCollection = db.collection("employeeAffiliations");

        // -------------------- ASSET ROUTES --------------------

        // Add Asset
        app.post('/addAsset', async (req, res) => {
            try {
                const newAdd = req.body;
                newAdd.availableQuantity = newAdd.quantity; // auto set
                newAdd.dateAdded = new Date(); // date add
                const result = await allAssetCollection.insertOne(newAdd);
                res.send(result);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to add asset" });
            }
        });


        // Get all assets by HR
        app.get('/assets', async (req, res) => {
            try {
                const hrEmail = req.query.email;
                const assets = await allAssetCollection.find({ hrEmail }).toArray();
                res.send(assets);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to fetch assets" });
            }
        });
        // Get all assets employee requests page
        app.get('/allassets', async (req, res) => {
            try {
                const assets = await allAssetCollection.find({}).toArray();
                res.send(assets);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to fetch assets" });
            }
        });



        // Delete asset

        app.delete('/assets/:id', async (req, res) => {
            try {
                const id = req.params.id;
                const result = await allAssetCollection.deleteOne({ _id: new ObjectId(id) });
                res.send(result);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to delete asset" });
            }
        });



        // -------------------- USER ROUTES --------------------

        // Add/update user
        app.post('/users', async (req, res) => {
            const userData = req.body;
            userData.create_at = new Date().toISOString();
            userData.last_loggedIn = new Date().toISOString();

            const query = { email: userData.email };
            const exists = await usersCollection.findOne(query);

            if (exists) {
                const result = await usersCollection.updateOne(query, { $set: { last_loggedIn: new Date().toISOString() } });
                return res.send({ message: "User updated", result });
            }

            const result = await usersCollection.insertOne(userData);
            res.send(result);
        });

        // Get user role
        app.get('/user/role/:email', async (req, res) => {
            const email = req.params.email;
            const user = await usersCollection.findOne({ email });
            res.send({ role: user?.role });
        });

        // -------------------- REQUEST ROUTES --------------------

        // Create request
        app.post("/requests", async (req, res) => {
            const request = req.body;

            const newRequest = {
                ...request,
                requestDate: new Date(),
                requestStatus: "pending",
                approvalDate: null,
                processedBy: null
            };

            const result = await requestsCollection.insertOne(newRequest);
            res.send(result);
        });


        // Get requests for HR
        app.get("/requests/hr/:email", async (req, res) => {
            const hrEmail = req.params.email;
            const result = await requestsCollection.find({ hrEmail }).toArray();
            res.send(result);
        });

        // Approve request
        app.patch("/requests/approve/:id", async (req, res) => {
            const requestId = req.params.id;
            const request = await requestsCollection.findOne({ _id: new ObjectId(requestId) });
            if (!request) return res.status(404).send({ message: "Request not found" });

            // 1️⃣ Employee affiliation
            const existingEmployee = await employeeAffiliationsCollection.findOne({
                employeeEmail: request.requesterEmail,
                hrEmail: request.hrEmail
            });

            if (!existingEmployee) {
                await employeeAffiliationsCollection.insertOne({
                    employeeEmail: request.requesterEmail,
                    employeeName: request.requesterName,
                    hrEmail: request.hrEmail,
                    companyName: request.companyName,
                    affiliationDate: new Date(),
                    status: "active"
                });
                await usersCollection.updateOne({ email: request.hrEmail }, { $inc: { currentEmployees: 1 } });
            }

            // 2️⃣ Deduct asset quantity
            await allAssetCollection.updateOne({ _id: new ObjectId(request.assetId) }, { $inc: { availableQuantity: -1 } });

            // 3️⃣ Assign asset
            await assignedAssetsCollection.insertOne({
                assetId: request.assetId,
                assetName: request.assetName,
                assetImage: request.assetImage || "",
                assetType: request.assetType,
                employeeEmail: request.requesterEmail,
                employeeName: request.requesterName,
                hrEmail: request.hrEmail,
                companyName: request.companyName,
                assignmentDate: new Date(),
                returnDate: null,
                status: "assigned"
            });

            // 4️⃣ Update request
            const result = await requestsCollection.updateOne(
                { _id: new ObjectId(requestId) },
                { $set: { requestStatus: "approved", approvalDate: new Date(), processedBy: request.hrEmail } }
            );

            res.send(result);
        });

        // Reject request
        app.patch("/requests/reject/:id", async (req, res) => {
            const id = req.params.id;
            const result = await requestsCollection.updateOne({ _id: new ObjectId(id) }, {
                $set: { requestStatus: "rejected", approvalDate: new Date(), processedBy: "HR" }
            });
            res.send(result);
        });

        // -------------------- ASSIGNED ASSETS --------------------

        // Get my assets (employee)
        app.get("/my-assets/:email", async (req, res) => {
            const email = req.params.email;
            const result = await assignedAssetsCollection.find({ employeeEmail: email }).toArray();
            res.send(result);
        });

        // Return asset
        app.patch("/assets/return/:id", async (req, res) => {
            const assignedId = req.params.id;
            const asset = await assignedAssetsCollection.findOne({ _id: new ObjectId(assignedId) });
            if (!asset) return res.status(404).send({ message: "Asset not found" });

            await allAssetCollection.updateOne({ _id: new ObjectId(asset.assetId) }, { $inc: { availableQuantity: 1 } });
            const result = await assignedAssetsCollection.updateOne(
                { _id: new ObjectId(assignedId) },
                { $set: { status: "returned", returnDate: new Date() } }
            );

            res.send(result);
        });

        // -------------------- EMPLOYEE AFFILIATIONS --------------------

        // Get employees for HR
        app.get("/employees/hr/:email", async (req, res) => {
            const hrEmail = req.params.email;
            const result = await employeeAffiliationsCollection.find({ hrEmail, status: "active" }).toArray();
            res.send(result);
        });

        // team api
        app.get("/team", async (req, res) => {
            try {
                const team = await employeeAffiliationsCollection.find({
                    status: "active"
                }).toArray();

                const teamWithImage = await Promise.all(
                    team.map(async (member) => {
                        const user = await usersCollection.findOne({
                            email: member.employeeEmail
                        });

                        return {
                            _id: member._id,
                            employeeName: member.employeeName,
                            employeeEmail: member.employeeEmail,
                            companyName: member.companyName,
                            affiliationDate: member.affiliationDate,
                            image: user?.image || "https://via.placeholder.com/150"
                        };
                    })
                );

                console.log("Final team data:", teamWithImage);
                res.send(teamWithImage);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to fetch team" });
            }
        });

        app.get("/profile/:email", async (req, res) => {
            try {
                const email = decodeURIComponent(req.params.email); // @ & . safe handling
                const user = await usersCollection.findOne({ email });

                if (!user) return res.status(404).send({ error: "User not found" });

                // Current active company affiliations
                const affiliations = await employeeAffiliationsCollection.find({
                    employeeEmail: email,
                    status: "active"
                }).toArray();

                // Send combined data
                res.send({
                    _id: user._id,
                    name: user.name,
                    email: user.email,
                    image: user.image || "https://via.placeholder.com/150",
                    role: user.role,
                    affiliations: affiliations.map(a => ({
                        companyName: a.companyName || "N/A",
                        hrEmail: a.hrEmail,
                        affiliationDate: a.affiliationDate
                    }))
                });
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to fetch profile" });
            }
        });
        app.put("/profile/:email", async (req, res) => {
            try {
                const email = decodeURIComponent(req.params.email);
                const { name, image } = req.body;

                const updateDoc = {};
                if (name) updateDoc.name = name;
                if (image) updateDoc.image = image;

                const result = await usersCollection.updateOne(
                    { email },
                    { $set: updateDoc }
                );

                res.send({ message: "Profile updated successfully", result });
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to update profile" });
            }
        });



        // Remove employee
        app.patch("/employees/remove/:id", async (req, res) => {
            const id = req.params.id;
            const employee = await employeeAffiliationsCollection.findOne({ _id: new ObjectId(id) });
            if (!employee) return res.status(404).send({ message: "Employee not found" });

            await employeeAffiliationsCollection.updateOne({ _id: new ObjectId(id) }, { $set: { status: "inactive" } });
            await usersCollection.updateOne({ email: employee.hrEmail }, { $inc: { currentEmployees: -1 } });
            res.send({ message: "Employee removed" });
        });

        console.log("Backend running...");
    } catch (err) {
        console.error(err);
    }


}

run().catch(console.dir);

app.get('/', (req, res) => res.send('Server running'));
app.listen(port, () => console.log(`Server listening on ${port}`));
