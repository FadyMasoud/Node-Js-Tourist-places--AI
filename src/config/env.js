// src/config/env.js
import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: process.env.PORT || 4000,
  nodeEnv: process.env.NODE_ENV || 'development',
  opentripmapApiKey: process.env.OPENTRIPMAP_API_KEY || '', // keep if you still want it
//   openaiApiKey: process.env.OPENAI_API_KEY || '',
};