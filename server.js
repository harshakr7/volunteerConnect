const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcrypt");
require("dotenv").config();

const app = express();
app.use(express.json());
app.use(cors());
// ----------------- Volunteer Model -----------------
const volunteerSchema = new mongoose.Schema({
  full_name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  location: String,
  skills: String,
}, { timestamps: true });

const Volunteer = mongoose.model("Volunteer", volunteerSchema);

// ----------------- NGO Model -----------------
const ngoSchema = new mongoose.Schema({
  ngo_name: { type: String, required: true },
  ngo_email: { type: String, required: true, unique: true },
  ngo_password: { type: String, required: true },
  contact_person: String,
  ngo_type: String,
  website: String,
  description: String,
}, { timestamps: true });

const NGO = mongoose.model("NGO", ngoSchema);
// models/Opportunity.js
const opportunitySchema = new mongoose.Schema({
  title: String,
  description: String,
  category: String,
  location: String,
  duration: String,
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: "NGO" },
  deadline: { type: Date, required: true },   // 👈 required field
  createdAt: { type: Date, default: Date.now }
});
const Opportunity = mongoose.model("Opportunity", opportunitySchema);


// ----------------- Routes -----------------

// Volunteer Register
app.post("/api/register/volunteer", async (req, res) => {
  try {
    const { full_name, email, password, location, skills } = req.body;
    if (await Volunteer.findOne({ email })) {
      return res.status(400).json({ message: "Volunteer already exists" });
    }
    const hashed = await bcrypt.hash(password, 10);
    const volunteer = new Volunteer({ full_name, email, password: hashed, location, skills });
    await volunteer.save();
    res.status(201).json({ message: "Volunteer registered successfully",
       _id: volunteer._id 
     });
  } catch (err) { res.status(500).json({ message: "Server error" }); }
});

// NGO Register
app.post("/api/register/ngo", async (req, res) => {
  try {
    const { ngo_name, ngo_email, ngo_password, contact_person, ngo_type, website, description } = req.body;
    if (await NGO.findOne({ ngo_email })) {
      return res.status(400).json({ message: "NGO already exists" });
    }
    const hashed = await bcrypt.hash(ngo_password, 10);
    const ngo = new NGO({ ngo_name, ngo_email, ngo_password: hashed, contact_person, ngo_type, website, description });
    await ngo.save();
    res.status(201).json({ message: "NGO registered successfully" });
  } catch (err) { res.status(500).json({ message: "Server error" }); }
});
// Unified Login (Volunteer + NGO)
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // Try volunteer
    let volunteer = await Volunteer.findOne({ email });
    if (volunteer) {
      const match = await bcrypt.compare(password, volunteer.password);
      if (!match) return res.status(400).json({ message: "Invalid credentials" });
      return res.json({ userId: volunteer._id, userType: "volunteer" });
    }

    // Try NGO
    let ngo = await NGO.findOne({ ngo_email: email });
    if (ngo) {
      const match = await bcrypt.compare(password, ngo.ngo_password);
      if (!match) return res.status(400).json({ message: "Invalid credentials" });
      return res.json({ userId: ngo._id, userType: "ngo" });
    }

    res.status(404).json({ message: "User not found" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// Update Volunteer Profile
app.put("/api/volunteers/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // Prevent updating email to an existing one
    if (updates.email) {
      const existing = await Volunteer.findOne({ email: updates.email, _id: { $ne: id } });
      if (existing) return res.status(400).json({ message: "Email already in use" });
    }

    const updatedVolunteer = await Volunteer.findByIdAndUpdate(id, updates, { new: true });
    if (!updatedVolunteer) return res.status(404).json({ message: "Volunteer not found" });

    res.json({ message: "Profile updated successfully", volunteer: updatedVolunteer });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// Fetch data for dashboards
// Get Volunteer by ID
app.get("/api/volunteers/:id", async (req, res) => {
  try {
    const volunteer = await Volunteer.findById(req.params.id);
    if (!volunteer) return res.status(404).json({ message: "Volunteer not found" });
    res.json(volunteer);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});
// Get all NGOs
app.get("/api/ngos", async (req, res) => {
  res.json(await NGO.find());
});


// Test route
app.get("/", (req, res) => {
  res.send("Backend is running 🚀");
});
// ----------------- Opportunity Routes -----------------

// Create opportunity (NGO posts)
app.post("/api/opportunities", async (req, res) => {
  try {
    if (!req.body.deadline) {
      return res.status(400).json({ error: "Deadline is required" });
    }

    const opportunity = new Opportunity(req.body);
    await opportunity.save();
    res.status(201).json(opportunity);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get all active opportunities
app.get("/api/opportunities/active", async (req, res) => {
  try {
    const opportunities = await Opportunity.find({
      deadline: { $gte: new Date() }
    }).sort({ createdAt: -1 });

    res.json(opportunities);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get latest 6 for homepage
app.get("/api/opportunities/latest", async (req, res) => {
  try {
    const opportunities = await Opportunity.find({
      deadline: { $gte: new Date() }
    })
      .sort({ createdAt: -1 })
      .limit(6);

    res.json(opportunities);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ----------------- MongoDB Connection & Server -----------------
const PORT = process.env.PORT || 5000;

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log("✅ MongoDB connected");
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => console.error("❌ DB connection error:", err));
