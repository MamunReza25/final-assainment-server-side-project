const express = require('express')
const cors = require("cors")
const { MongoClient, ServerApiVersion } = require('mongodb');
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
        const requestAssetCollection = db.collection("requestAsset");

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
        //  RequesrRoute
        app.post('/requestAsset', async (req, res) => {
            try {
                const newAdd = req.body;
                const result = await requestAssetCollection.insertOne(newAdd);
                res.send(result);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to add asset" });
            }
        });
        //  Requesr get Route
        app.get('/requestAsset', async (req, res) => {
            try {

                const result = await requestAssetCollection.find().toArray();
                res.send(result);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to add asset" });
            }
        });

        //  all assets
        app.get('/assets', async (req, res) => {
            try {
                const assets = await allAssetCollection.find().toArray();
                res.send(assets);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to fetch assets" });
            }
        });


        // update api put method
        app.put('/assets/:id', async (req, res) => {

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
        app.delete('/assets/:id', async (req, res) => {
            try {
                const id = req.params.id;
                const query = { _id: new ObjectId(id) };
                const result = await allAssetCollection.deleteOne(query)
                res.send(result)
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Failed to fetch assets" });
            }

        })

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
