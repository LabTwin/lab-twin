import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema(
  {
    workstationId: { type: String, required: true, index: true },
    modelVersion: { type: String, required: true },
    modelValidated: { type: Boolean, required: true },
    horizonDays: Number,
    probability: Number,
    features: mongoose.Schema.Types.Mixed,
    predictedAt: { type: Date, default: Date.now }
  },
  { timestamps: false }
);

predictionSchema.index({ predictedAt: 1 }, { expireAfterSeconds: 180 * 86400 });

export const ModelPrediction = mongoose.model('ModelPrediction', predictionSchema, 'modelPredictions');
