const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const app = express();
const port = process.env.PORT || 3000;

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
  }
});

async function run() {
  try {
    await client.connect();

    const db = client.db('marathon-management-system');
    const marathonCollection = db.collection('marathon');
    const upcomingMarathon = db.collection('upcomingMarathon');
    const registrationCollection = db.collection('registrations'); // ✅ Important

    // 👉 GET 6 Latest Marathons
    app.get('/marathons', async (req, res) => {
      try {
        const marathons = await marathonCollection.find().limit(6).toArray();
        res.send(marathons);
      } catch (err) {
        res.status(500).send({ message: 'Failed to fetch marathons', error: err });
      }
    });

    // 👉 GET Single Marathon by ID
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

   // GET marathons by user
app.get('/my-marathons', async (req, res) => {
  const email = req.query.email;
  if (!email) {
    return res.status(400).send({ message: 'Missing user email' });
  }

  const result = await marathonCollection.find({ creatorEmail: email }).toArray();
  res.send(result);
});











    // 👉 POST a New Marathon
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


    
    // 👉 PATCH: Increment Registration Count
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

   // ✅ PATCH (update a marathon by ID)
app.patch('/marathons/:id', async (req, res) => {
  const id = req.params.id;
  const updatedData = req.body;
  const result = await marathonCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: updatedData }
  );
  res.send(result);
});

   // ✅ DELETE marathon by ID
app.delete('/marathons/:id', async (req, res) => {
  const id = req.params.id;
  const result = await marathonCollection.deleteOne({ _id: new ObjectId(id) });
  res.send(result);
});

    // GET all registrations (or filter by user email)
app.get('/registrations', async (req, res) => {
  try {
    const email = req.query.email;
    const filter = email ? { email: email } : {};
    const result = await registrationCollection.find(filter).toArray();
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: 'Failed to fetch registrations', error });
  }
}); 
    // 👉 POST Registration Data
    app.post('/registrations', async (req, res) => {
      try {
        const registration = req.body;
        const result = await registrationCollection.insertOne(registration);
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to register', error });
      }
    });

    app.delete('/registrations/:id', async (req, res) => {
      const id = req.params.id;
      const result = await registrationCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    



    // 👉 GET Upcoming Marathon (Static Collection)
    app.get('/upcomingMarathon', async (req, res) => {
      try {
        const cursor = upcomingMarathon.find();
        const result = await cursor.toArray();
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to fetch upcoming marathons', error });
      }
    });

    // ✅ Server Connection Test
    await client.db('admin').command({ ping: 1 });
    console.log('✅ Connected to MongoDB');
  } catch (err) {
    console.error('❌ MongoDB Connection Error:', err);
  }
}

run().catch(console.dir);

// Basic Test Route
app.get('/', (req, res) => {
  res.send('🏃 Marathon Management System Backend is running!');
});

// Start Server
app.listen(port, () => {
  console.log(`🚀 Server is running on http://localhost:${port}`);
});
