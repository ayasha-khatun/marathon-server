const express = require('express');
const cors = require('cors');
const app = express();
const jwt = require('jsonwebtoken');
const port = process.env.PORT || 3000;
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();

// Enhanced CORS configuration
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

app.use(express.json());

// MongoDB Connection with error handling
const uri = `mongodb+srv://${process.env.DB_USER}:${encodeURIComponent(process.env.DB_PASSWORD)}@cluster0.hdyrpo2.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
  connectTimeoutMS: 10000,
  socketTimeoutMS: 45000,
});

// Enhanced JWT Middleware with detailed error responses
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader) {
    return res.status(401).json({ 
      success: false,
      message: 'Authorization header is required',
      code: 'MISSING_AUTH_HEADER'
    });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({
      success: false,
      message: 'Invalid authorization format. Use: Bearer <token>',
      code: 'INVALID_AUTH_FORMAT'
    });
  }

  const token = parts[1];
  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({
        success: false,
        message: 'Invalid or expired token',
        code: 'INVALID_TOKEN',
        details: err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token signature'
      });
    }

    req.decoded = decoded;
    next();
  });
};

async function run() {
  try {
    await client.connect();
    console.log('✅ Successfully connected to MongoDB');

    const db = client.db('marathon-management-system');
    const marathonCollection = db.collection('marathon');
    const upcomingMarathon = db.collection('upcomingMarathon');
    const registrationCollection = db.collection('registrations');

    // Health check endpoint
    app.get('/health', (req, res) => {
      res.json({ 
        status: 'healthy', 
        timestamp: new Date().toISOString(),
        uptime: process.uptime().toFixed(2) + 's'
      });
    });

    // JWT Token Endpoint
    app.post('/jwt', (req, res) => {
      try {
        const { email } = req.body;
        
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
          return res.status(400).json({ 
            success: false,
            message: 'Valid email is required',
            code: 'INVALID_EMAIL'
          });
        }

        const token = jwt.sign(
          { email },
          process.env.JWT_SECRET,
          { expiresIn: '2h' }
        );

        res.json({
          success: true,
          token,
          expiresIn: 7200 // 2 hours in seconds
        });
      } catch (error) {
        console.error('JWT creation error:', error);
        res.status(500).json({
          success: false,
          message: 'Failed to create authentication token',
          code: 'TOKEN_CREATION_FAILED'
        });
      }
    });

    // Public Routes
    app.get('/marathons', async (req, res) => {
      try {
        const marathons = await marathonCollection.find()
          .sort({ createdAt: -1 })
          .limit(6)
          .toArray();
          
        res.json({ 
          success: true,
          data: marathons 
        });
      } catch (err) {
        console.error('Failed to fetch marathons:', err);
        res.status(500).json({
          success: false,
          message: 'Failed to retrieve marathons',
          code: 'MARATHONS_FETCH_FAILED'
        });
      }
    });

    app.get('/marathons/:id', async (req, res) => {
      try {
        const id = req.params.id;
        const result = await marathonCollection.findOne({ 
          _id: new ObjectId(id) 
        });

        if (!result) {
          return res.status(404).json({ 
            success: false,
            message: 'Marathon not found',
            code: 'MARATHON_NOT_FOUND'
          });
        }

        res.json({ success: true, data: result });
      } catch (error) {
        console.error('Marathon fetch error:', error);
        res.status(400).json({
          success: false,
          message: 'Invalid marathon ID',
          code: 'INVALID_ID'
        });
      }
    });

    app.get('/upcomingMarathon', async (req, res) => {
      try {
        const result = await upcomingMarathon.find().toArray();
        res.json({ success: true, data: result });
      } catch (error) {
        console.error('Upcoming marathons error:', error);
        res.status(500).json({
          success: false,
          message: 'Failed to retrieve upcoming marathons',
          code: 'UPCOMING_FETCH_FAILED'
        });
      }
    });

    // Protected Routes
    app.get('/my-marathons', verifyToken, async (req, res) => {
      try {
        const email = req.query.email;
        
        if (!email) {
          return res.status(400).json({
            success: false,
            message: 'Email query parameter is required',
            code: 'EMAIL_REQUIRED'
          });
        }

        if (req.decoded.email !== email) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized access to these resources',
            code: 'UNAUTHORIZED_ACCESS'
          });
        }

        const result = await marathonCollection.find({ 
          creatorEmail: email 
        }).toArray();
        
        res.json({ success: true, data: result });
      } catch (error) {
        console.error('My marathons error:', error);
        res.status(500).json({
          success: false,
          message: 'Failed to retrieve your marathons',
          code: 'USER_MARATHONS_FAILED'
        });
      }
    });

    app.post('/marathons', verifyToken, async (req, res) => {
      try {
        const { creatorEmail, ...marathonData } = req.body;
        
        if (req.decoded.email !== creatorEmail) {
          return res.status(403).json({
            success: false,
            message: 'You can only create marathons for your own account',
            code: 'CREATOR_MISMATCH'
          });
        }

        const marathon = {
          ...marathonData,
          creatorEmail,
          createdAt: new Date(),
          totalRegistration: 0
        };

        const result = await marathonCollection.insertOne(marathon);
        res.status(201).json({ 
          success: true,
          message: 'Marathon created successfully',
          data: result
        });
      } catch (error) {
        console.error('Create marathon error:', error);
        res.status(500).json({
          success: false,
          message: 'Failed to create marathon',
          code: 'MARATHON_CREATION_FAILED'
        });
      }
    });

    app.patch('/marathons/:id/increment', async (req, res) => {
      try {
        const id = req.params.id;
        const result = await marathonCollection.updateOne(
          { _id: new ObjectId(id) },
          { $inc: { totalRegistration: 1 } }
        );
        
        if (result.matchedCount === 0) {
          return res.status(404).json({
            success: false,
            message: 'Marathon not found',
            code: 'MARATHON_NOT_FOUND'
          });git
        }
        
        res.json({ success: true, data: result });
      } catch (err) {
        console.error('Increment error:', err);
        res.status(500).json({
          success: false,
          message: 'Failed to update registration count',
          code: 'REGISTRATION_UPDATE_FAILED'
        });
      }
    });

    app.patch('/marathons/:id', verifyToken, async (req, res) => {
      try {
        const id = req.params.id;
        const updatedData = req.body;
        
        // First get marathon to verify ownership
        const marathon = await marathonCollection.findOne({ 
          _id: new ObjectId(id) 
        });
        
        if (!marathon) {
          return res.status(404).json({
            success: false,
            message: 'Marathon not found',
            code: 'MARATHON_NOT_FOUND'
          });
        }
        
        if (req.decoded.email !== marathon.creatorEmail) {
          return res.status(403).json({
            success: false,
            message: 'You can only update your own marathons',
            code: 'UPDATE_NOT_ALLOWED'
          });
        }

        const result = await marathonCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: updatedData }
        );
        
        res.json({ success: true, data: result });
      } catch (error) {
        console.error('Update marathon error:', error);
        res.status(500).json({
          success: false,
          message: 'Failed to update marathon',
          code: 'MARATHON_UPDATE_FAILED'
        });
      }
    });

    app.delete('/marathons/:id', verifyToken, async (req, res) => {
      try {
        const id = req.params.id;
        
        // First get marathon to verify ownership
        const marathon = await marathonCollection.findOne({ 
          _id: new ObjectId(id) 
        });
        
        if (!marathon) {
          return res.status(404).json({
            success: false,
            message: 'Marathon not found',
            code: 'MARATHON_NOT_FOUND'
          });
        }
        
        if (req.decoded.email !== marathon.creatorEmail) {
          return res.status(403).json({
            success: false,
            message: 'You can only delete your own marathons',
            code: 'DELETE_NOT_ALLOWED'
          });
        }

        const result = await marathonCollection.deleteOne({ 
          _id: new ObjectId(id) 
        });
        
        res.json({ 
          success: true,
          message: 'Marathon deleted successfully',
          data: result
        });
      } catch (error) {
        console.error('Delete marathon error:', error);
        res.status(500).json({
          success: false,
          message: 'Failed to delete marathon',
          code: 'MARATHON_DELETE_FAILED'
        });
      }
    });

    app.get('/registrations', verifyToken, async (req, res) => {
      try {
        const email = req.query.email;
        
        if (!email) {
          return res.status(400).json({
            success: false,
            message: 'Email query parameter is required',
            code: 'EMAIL_REQUIRED'
          });
        }

        if (req.decoded.email !== email) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized access to registrations',
            code: 'UNAUTHORIZED_ACCESS'
          });
        }

        const result = await registrationCollection.find({ 
          email: email 
        }).toArray();
        
        res.json({ success: true, data: result });
      } catch (error) {
        console.error('Registrations error:', error);
        res.status(500).json({
          success: false,
          message: 'Failed to retrieve registrations',
          code: 'REGISTRATIONS_FETCH_FAILED'
        });
      }
    });

    app.post('/registrations', verifyToken, async (req, res) => {
      try {
        const { email, ...registrationData } = req.body;
        
        if (req.decoded.email !== email) {
          return res.status(403).json({
            success: false,
            message: 'You can only register with your own email',
            code: 'EMAIL_MISMATCH'
          });
        }

        const registration = {
          ...registrationData,
          email,
          registeredAt: new Date()
        };

        const result = await registrationCollection.insertOne(registration);
        res.status(201).json({ 
          success: true,
          message: 'Registration successful',
          data: result
        });
      } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({
          success: false,
          message: 'Failed to register for marathon',
          code: 'REGISTRATION_FAILED'
        });
      }
    });

    app.delete('/registrations/:id', verifyToken, async (req, res) => {
      try {
        const id = req.params.id;
        
        // First get registration to verify ownership
        const registration = await registrationCollection.findOne({ 
          _id: new ObjectId(id) 
        });
        
        if (!registration) {
          return res.status(404).json({
            success: false,
            message: 'Registration not found',
            code: 'REGISTRATION_NOT_FOUND'
          });
        }
        
        if (req.decoded.email !== registration.email) {
          return res.status(403).json({
            success: false,
            message: 'You can only delete your own registrations',
            code: 'DELETE_NOT_ALLOWED'
          });
        }

        const result = await registrationCollection.deleteOne({ 
          _id: new ObjectId(id) 
        });
        
        res.json({ 
          success: true,
          message: 'Registration deleted successfully',
          data: result
        });
      } catch (error) {
        console.error('Delete registration error:', error);
        res.status(500).json({
          success: false,
          message: 'Failed to delete registration',
          code: 'REGISTRATION_DELETE_FAILED'
        });
      }
    });

  } catch (err) {
    console.error('❌ MongoDB Connection Error:', err);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received. Closing server...');
  await client.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received. Closing server...');
  await client.close();
  process.exit(0);
});

// Start server
run().then(() => {
  app.listen(port, () => {
    console.log(`🚀 Server running on http://localhost:${port}`);
    console.log(`🔐 JWT Secret: ${process.env.JWT_SECRET ? 'Set' : 'Missing!'}`);
  });
}).catch(err => {
  console.error('❌ Failed to start server:', err);
  process.exit(1);
});