const express = require('express');
const cors = require('cors');
require('dotenv').config();

const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const admin = require('firebase-admin');
const serviceAccount = require('./firebase-service-account.json');

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const app = express();
const port = process.env.PORT || 3000;


app.use(cors({
    origin: ['https://ph-assignment-11-56f1e.web.app', 'https://your-frontend.vercel.app'], // ✅ Frontend URL
    credentials: true
}));

app.use(express.json());
app.use(cookieParser());


const JWT_SECRET = process.env.JWT_SECRET;

const verifyJWT = (req, res, next) => {
    const token = req.cookies.token;

    if (!token) {
        return res.status(401).send({ message: 'Unauthorized' });
    }

    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(403).send({ message: 'Forbidden' });
        }
        req.decoded = decoded;
        next();
    });
};




const db_password = "ph_assignment_11_password"
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.q5x5vkb.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    // jwt 
    app.post('/jwt', async (req, res) => {
        const { idToken } = req.body;

        try {
            const decodedUser = await admin.auth().verifyIdToken(idToken);
            const email = decodedUser.email;

            const token = jwt.sign({ email }, JWT_SECRET, { expiresIn: '7d' });

            const isProduction = process.env.NODE_ENV === 'production';

          res.cookie('token', token, {
              httpOnly: true,
              secure: isProduction,   // true in production, false in dev
              sameSite: isProduction ? 'None' : 'Lax',  // None for cross-origin
              maxAge: 7 * 24 * 60 * 60 * 1000
          }).send({ success: true });
        } catch (error) {
            res.status(401).send({ error: 'Unauthorized' });
        }
    });

    app.post('/logout', (req, res) => {
      res.clearCookie('token', {
        httpOnly: true,
        secure: false,   // ✅ true in production
        sameSite: 'Lax'
      }).send({ success: true });
    });


    const carsCollection = client.db('ph_assignment_11').collection('cars')

    // get raw
    app.get('/available', async (req, res) => {
      const { search, sort } = req.query;

      const filter = {};

      // ✅ Search Filter (by name, can expand later)
      if (search) {
        filter.carModel = { $regex: search, $options: 'i' };
      }

      // ✅ Sort Options
      let sortOption = {};

      if (sort === "new") {
        sortOption = { date: -1 };  // Newest first
      } else if (sort === "old") {
        sortOption = { date: 1 };   // Oldest first
      } else if (sort === "high") {
        sortOption = { dailyRentalPrice: -1 };  // High to low
      } else if (sort === "low") {
        sortOption = { dailyRentalPrice: 1 };   // Low to high
      }

      try {
        const cars = await carsCollection.find(filter).sort(sortOption).toArray();
        res.send(cars);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to fetch cars" });
      }
    });


    //sort get
    app.get('/cars', async(req, res) =>{
      const sort = { date: -1 };
      const result = await carsCollection.find().sort(sort).limit(6).toArray();
      res.send(result);
    })

    // details get
    app.get('/cars/details/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await carsCollection.findOne(query);
      res.send(result);
    });

    // my cars
    app.get('/mycars/:email', verifyJWT, async (req, res) => {
      const userEmail = req.decoded.email;
      const paramEmail = req.params.email;

      if (paramEmail !== userEmail) {
        return res.status(403).send({ message: 'Forbidden' });
      }

      const query = { user: paramEmail };
      const result = await carsCollection.find(query).toArray();

      res.send(result);
    });


    //post
    app.post('/cars', verifyJWT, async (req, res) => {
      const newCar = req.body;
      const userEmail = req.decoded.email;

      // ✅ Attach who added the car
      newCar.user = userEmail;

      const result = await carsCollection.insertOne(newCar);
      res.send(result);
    });

    // edit patch
    app.patch('/cars/details/:id', verifyJWT, async (req, res) => {
      const id = req.params.id;
      const updateFields = req.body;
      const userEmail = req.decoded.email;

      const query = { _id: new ObjectId(id) };
      const car = await carsCollection.findOne(query);

      if (!car) {
          return res.status(404).send({ message: 'Car not found' });
      }

      // ✅ Optional Ownership Check (if needed)
      if (car.user !== userEmail) {
          return res.status(403).send({ message: 'Forbidden. You cannot edit this car.' });
      }

      const updateDoc = {
          $set: updateFields,
      };

      const result = await carsCollection.updateOne(query, updateDoc);
      res.send(result);
    });


    // delet car
    app.delete('/cars/details/:id', verifyJWT, async (req, res) => {
      const id = req.params.id;
      const userEmail = req.decoded.email;

      const query = { _id: new ObjectId(id) };
      const car = await carsCollection.findOne(query);

      if (!car) {
          return res.status(404).send({ message: 'Car not found' });
      }

      // ✅ Optional: Check if the user is the owner
      if (car.user !== userEmail) {
          return res.status(403).send({ message: 'Forbidden. You cannot delete this car.' });
      }

      const result = await carsCollection.deleteOne(query);
      res.send(result);
    });

    // patch count
    app.patch('/cars/count/:id', async (req, res) => {
      const carId = req.params.id;
      const { action } = req.query; // action = "increase" or "decrease"

      let update;

      if (action === 'increase') {
          update = { $inc: { count: 1 } };
      } else if (action === 'decrease') {
          update = { $inc: { count: -1 } };
      } else {
          return res.status(400).send({ message: "Invalid action type" });
      }

      try {
          const result = await carsCollection.updateOne(
              { _id: new ObjectId(carId) },
              update
          );

          res.send(result);
      } catch (error) {
          console.error(error);
          res.status(500).send({ message: "Failed to update count" });
      }
    });





    //for booking
    const bookingsCollection = client.db('ph_assignment_11').collection('bookings')

    //booking post
    app.post('/bookings', verifyJWT, async (req, res) => {
      const newBooking = req.body;
      const userEmail = req.decoded.email;

      newBooking.user = userEmail;

      const result = await bookingsCollection.insertOne(newBooking);
      res.send(result);
    });

    // my bookings
    app.get('/bookings/:email', verifyJWT, async (req, res) => {
      const userEmail = req.decoded.email;
      const email = req.params.email;

      if (email !== userEmail) {
        return res.status(403).send({ message: 'Forbidden' });
      }
      const user = req.params.email;
      const query = { user: user };
      const result = await bookingsCollection.find(query).toArray();
      for (const booking of result){
        const carId = booking.booking_id;
        const carQr = {_id : new ObjectId(carId)}
        const car = await carsCollection.findOne(carQr);
        booking.carDetails=car;
      }
      res.send(result);
    });

    // patch edit booking
    // edit patch
    app.patch('/bookings/:id', verifyJWT, async (req, res) => {
      const id = req.params.id;
      const updateFields = req.body;
      const userEmail = req.decoded.email;

      const query = { _id: new ObjectId(id) };
      const booking = await bookingsCollection.findOne(query);

      if (!booking) {
          return res.status(404).send({ message: 'Booking not found' });
      }

      // ✅ Check if the booking belongs to the authenticated user
      if (booking.user !== userEmail) {
          return res.status(403).send({ message: 'Forbidden. You cannot update this booking.' });
      }

      const updateDoc = {
          $set: updateFields,
      };

      const result = await bookingsCollection.updateOne(query, updateDoc);
      res.send(result);
    });



    app.delete('/bookings/:id', verifyJWT, async (req, res) => {
      const id = req.params.id;
      const userEmail = req.decoded.email;

      const query = { _id: new ObjectId(id) };
      const booking = await bookingsCollection.findOne(query);

      if (!booking) {
          return res.status(404).send({ message: 'Booking not found' });
      }

      // ✅ Ownership Check
      if (booking.user !== userEmail) {
          return res.status(403).send({ message: 'Forbidden. You cannot delete this booking.' });
      }

      const result = await bookingsCollection.deleteOne(query);
      res.send(result);
  });




    

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    // console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);


app.get('/', (req,res)=>{
    res.send("hello there")
});

app.listen(port, () =>{
    console.log(`hi im from ${port} `)
});