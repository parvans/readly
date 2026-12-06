import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IShelf extends Document {
  userId: Types.ObjectId;
  label: string;
  labelLower: string;
  room: string;
  bookcase: string;
  shelfName: string;
  createdAt: Date;
  updatedAt: Date;
}

const shelfSchema = new Schema<IShelf>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    labelLower: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    room: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
    bookcase: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
    shelfName: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
  },
  { timestamps: true }
);

shelfSchema.index({ userId: 1, labelLower: 1 }, { unique: true });

export const Shelf: Model<IShelf> =
  mongoose.models.Shelf ?? mongoose.model<IShelf>('Shelf', shelfSchema);
