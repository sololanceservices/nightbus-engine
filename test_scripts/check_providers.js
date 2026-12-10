const mongoose = require('mongoose');
const ServiceProvider = require('../models/ServiceProvider');
require('dotenv').config({ path: '../.env' });

async function checkProviders() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/warrol-bus');
    const providers = await ServiceProvider.find().populate('userId', 'name email phone');
    console.log(JSON.stringify(providers, null, 2));
    await mongoose.disconnect();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkProviders();
