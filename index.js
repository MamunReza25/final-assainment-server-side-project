
const express = require('express')
const cors = require("cors")
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config()

const app = express()
const port = process.env.PORT || 3000

// middle ware
app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASSWORD}@cluster0.5cco7jl.mongodb.net/?appName=Cluster0`;
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        await client.connect();
        console.log("MongoDB connected successfully");

        const db = client.db("assetVerse");
        const allAssetCollection = db.collection("allAsset");
        const usersCollection = db.collection("users");
        const requestsCollection = db.collection("requestAsset");

        //  Add Asset Route
        app.post('/addAsset', async (req, res) => {
            try {
                const newAdd = req.body;
                const result = await allAssetCollection.insertOne(newAdd);
                res.send(result);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to add asset" });
            }
        });


        //  all assets
        app.get('/assets', async (req, res) => {
            try {
                const query = req.params.email
                const assets = await allAssetCollection.find(query).toArray();
                res.send(assets);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to fetch assets" });
            }
        });


        // update api put method
        app.put('/assete/update/:id', async (req, res) => {

            try {
                const id = req.params.id;
                const data = req.body;
                console.log(`need id`, id)
                const query = { _id: new ObjectId(id) };
                const update = {
                    $set: data
                }
                const result = await allAssetCollection.updateOne(query, update)
                res.send(result)
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to fetch assets" });
            }

        })

        // Delete api
        app.delete('/assets/dalete/:id', async (req, res) => {
            const id = req.params.id;
            const query = { _id: new ObjectId(id) }
            try {
                const result = await allAssetCollection.deleteOne(query);
                console.log("Delete result:", result);
                res.send(result);
            } catch (err) {
                console.error("Delete error:", err);
                res.status(500).send({ error: "Delete failed" });
            }
        });



        // save or update useraccount api
        app.post('/users', async (req, res) => {
            const userData = req.body
            userData.create_at = new Date().toISOString()
            userData.last_loggedIn = new Date().toISOString()

            const query = {
                email: userData.email,
            }
            const alreadyExits = await usersCollection.findOne(query)
            console.log("already exsit----", !!alreadyExits)
            if (alreadyExits) {
                const result = await usersCollection.updateOne(query, {
                    $set: {
                        last_loggedIn: new Date().toISOString(),
                    },
                })
                return res.send({ message: "User updated", result });
            }
            console.log(userData)
            const result = await usersCollection.insertOne(userData);
            res.send(result);
        })






        // employeer

        // CREATE REQUEST
        app.post("/requests", async (req, res) => {
            const request = {
                ...req.body,
                requestDate: new Date(),
                approvalDate: null,
                requestStatus: "pending",
                processedBy: null,
            };

            const result = await requestsCollection.insertOne(request);
            res.send(result);
        });

        // GET all requests for HR
        app.get("/requests/hr/:email", async (req, res) => {
            const hrEmail = req.params.email;

            const result = await requestsCollection.find({
                hrEmail: hrEmail
            }).toArray();

            res.send(result);
        });

        // request aprove hr
        app.patch("/requests/approve/:id", async (req, res) => {
            const requestId = req.params.id;

            const request = await requestsCollection.findOne({
                _id: new ObjectId(requestId)
            });

            if (!request) {
                return res.send({ message: "Request not found" });
            }

            // reduce asset quantity
            await allAssetCollection.updateOne(
                { _id: new ObjectId(request.assetId) },
                { $inc: { availableQuantity: -1 } }
            );

            // update request
            const result = await requestsCollection.updateOne(
                { _id: new ObjectId(requestId) },
                {
                    $set: {
                        requestStatus: "approved",
                        approvalDate: new Date(),
                        processedBy: request.hrEmail
                    }
                }
            );

            res.send(result);
        });
        // hr reject putch
        app.patch("/requests/reject/:id", async (req, res) => {
            const id = req.params.id;

            const result = await requestsCollection.updateOne(
                { _id: new ObjectId(id) },
                {
                    $set: {
                        requestStatus: "rejected",
                        approvalDate: new Date(),
                        processedBy: "HR"
                    }
                }
            );

            res.send(result);
        });

        // get a user's role
        app.get('/user/role/:email', async (req, res) => {
            const email = req.params.email
            const result = await usersCollection.findOne({ email })
            res.send({ role: result?.role })
        })

        // Ping
        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment successfully!");

    } catch (err) {
        console.error(err);
    }





}

run().catch(console.dir);

// Root route
app.get('/', (req, res) => {
    res.send('Hello express and mongodb server connected')
})

// Start server
app.listen(port, () => {
    console.log(`Express server listening on port ${port}`)
})
