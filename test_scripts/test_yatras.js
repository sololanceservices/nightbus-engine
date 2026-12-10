const mongoose = require('mongoose');
const YatraBooking = require('../models/YatraBooking');
const Journey = require('../models/Journey');
require('../models/Segment');
require('../models/Bus');
require('../models/Route');

mongoose.connect('mongodb://localhost:27017/nightbus').then(async () => {
  const yatraBookings = await YatraBooking.find({}).lean();
  console.log("YatraBookings total count:", yatraBookings.length);
  
  const journeyYatras = await Journey.find({
    $or: [{isYatra: true}, {bookingType: 'yatra'}, {bookingType: 'package'}]
  }).populate({
    path: 'segments',
    populate: [{path: 'busId'}, {path: 'routeId'}]
  }).lean();
  
  console.log("JourneyYatras total count:", journeyYatras.length);
  if(journeyYatras.length > 0) {
      console.log(JSON.stringify(journeyYatras[0], null, 2));
  }
  process.exit(0);
});
