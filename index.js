const express = require('express');
const cors = require('cors');
const app = express();
const jwt = require('jsonwebtoken');
const port = process.env.PORT || 3000;
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB URI
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASSWORD}@cluster0.hdyrpo2.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// MongoDB Client
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

// 🔐 JWT Middleware Function
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).send({ message: 'Unauthorized access' });

  const token = authHeader.split(' ')[1];

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).send({ message: 'Forbidden access' });

    req.decoded = decoded;
    next();
  });
};

async function run() {
  try {
    await client.connect();

    const db = client.db('marathon-management-system');
    const marathonCollection = db.collection('marathon');
    const upcomingMarathon = db.collection('upcomingMarathon');
    const registrationCollection = db.collection('registrations');

    // 🔑 JWT Token Create
    app.post('/jwt', (req, res) => {
      const user = req.body;
      const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '2h' });
      res.send({ token });
    });

    // 🏁 Home Page: Get 6 Latest Marathons
    app.get('/marathons', async (req, res) => {
      try {
        const marathons = await marathonCollection.find().limit(6).toArray();
        res.send(marathons);
      } catch (err) {
        res.status(500).send({ message: 'Failed to fetch marathons', error: err });
      }
    });

    // 🧾 Get Single Marathon by ID
    app.get('/marathons/:id', async (req, res) => {
      try {
        const id = req.params.id;
        const result = await marathonCollection.findOne({ _id: new ObjectId(id) });
        if (!result) return res.status(404).send({ message: 'Marathon not found' });
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Invalid ID format', error });
      }
    });

    // 🔒 My Marathons (Protected by JWT)
    app.get('/my-marathons', verifyToken, async (req, res) => {
      const email = req.query.email;

      if (!email) return res.status(400).send({ message: 'Missing user email' });

      if (req.decoded.email !== email) {
        return res.status(403).send({ message: 'Forbidden - email mismatch' });
      }

      const result = await marathonCollection.find({ creatorEmail: email }).toArray();
      res.send(result);
    });

    // ➕ Add New Marathon
    app.post('/marathons', async (req, res) => {
      try {
        const marathon = {
          ...req.body,
          createdAt: new Date(),
        };
        const result = await marathonCollection.insertOne(marathon);
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to add marathon', error });
      }
    });

    // 🔄 Increment totalRegistration
    app.patch('/marathons/:id/increment', async (req, res) => {
      try {
        const id = req.params.id;
        const result = await marathonCollection.updateOne(
          { _id: new ObjectId(id) },
          { $inc: { totalRegistration: 1 } }
        );
        res.send(result);
      } catch (err) {
        res.status(500).send({ message: 'Failed to increment', error: err });
      }
    });

    // ✏️ Update a Marathon
    app.patch('/marathons/:id', async (req, res) => {
      const id = req.params.id;
      const updatedData = req.body;
      const result = await marathonCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );
      res.send(result);
    });

    // ❌ Delete Marathon
    app.delete('/marathons/:id', async (req, res) => {
      const id = req.params.id;
      const result = await marathonCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    // 🧾 Registrations List (Protected)
    app.get('/registrations', verifyToken, async (req, res) => {
      try {
        const email = req.query.email;
        const filter = email ? { email: email } : {};

        if (email && req.decoded.email !== email) {
          return res.status(403).send({ message: 'Forbidden - email mismatch' });
        }

        const result = await registrationCollection.find(filter).toArray();
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to fetch registrations', error });
      }
    });

    // 📝 Register for Marathon
    app.post('/registrations', async (req, res) => {
      try {
        const registration = req.body;
        const result = await registrationCollection.insertOne(registration);
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to register', error });
      }
    });

    //Delete Registration
    app.delete('/registrations/:id', async (req, res) => {
      const id = req.params.id;
      const result = await registrationCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    //  Upcoming Static Marathons
    app.get('/upcomingMarathon', async (req, res) => {
      try {
        const cursor = upcomingMarathon.find();
        const result = await cursor.toArray();
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to fetch upcoming marathons', error });
      }
    });

    // Test DB connection
    await client.db('admin').command({ ping: 1 });
    console.log('Connected to MongoDB');
  } catch (err) {
    console.error('MongoDB Connection Error:', err);
  }
}

run().catch(console.dir);

// Root route
app.get('/', (req, res) => {
  res.send('Marathon Management System Backend is running!');
});

// Start Server
app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
