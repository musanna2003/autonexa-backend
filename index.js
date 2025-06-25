const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const app = express();
const port = process.env.PORT || 3000;


app.use(cors());
app.use(express.json());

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
    app.get('/mycars/:email', async (req, res) => {
      const user = req.params.email;
      const query = { user: user };
      const result = await carsCollection.find(query).toArray();
      res.send(result);
    });

    //post
    app.post('/cars', async(req,res) => {
      const newPost = req.body;
      console.log(newPost);
      const result = await carsCollection.insertOne(newPost);
      res.send(result);
    })

    // edit patch
    app.patch('/cars/details/:id', async (req, res) => {
      const id = req.params.id;
      const updateFields = req.body;

      const query = { _id: new ObjectId(id) };
      const updateDoc = {
        $set: updateFields
      };

      const result = await carsCollection.updateOne(query, updateDoc);
      res.send(result);
    });


    // delet car
    app.delete('/cars/details/:id', async(req,res) =>{
      const id = req.params.id;
      const query = {_id:new ObjectId(id)}
      const result = await carsCollection.deleteOne(query);
      res.send(result);
    })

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
    app.post('/bookings', async(req,res) => {
      const newPost = req.body;
      console.log(newPost);
      const result = await bookingsCollection.insertOne(newPost);
      res.send(result);
    });

    // my bookings
    app.get('/bookings/:email', async (req, res) => {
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
    app.patch('/bookings/:id', async (req, res) => {
      const id = req.params.id;
      const updateFields = req.body;

      const query = { _id: new ObjectId(id) };
      const updateDoc = {
        $set: updateFields
      };

      const result = await bookingsCollection.updateOne(query, updateDoc);
      res.send(result);
    });


    app.delete('/bookings/:id', async(req,res) =>{
      const id = req.params.id;
      const query = {_id:new ObjectId(id)}
      const result = await bookingsCollection.deleteOne(query);
      res.send(result);
    })



    

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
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