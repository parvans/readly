import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IWishlistItem extends Document {
  userId: Types.ObjectId;
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  coverImageUrl: string;
  summary: string;
  notes: string;
  publicationYear: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const wishlistItemSchema = new Schema<IWishlistItem>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    author: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    isbn: {
      type: String,
      trim: true,
      maxlength: 32,
      default: '',
    },
    totalPages: {
      type: Number,
      required: true,
      min: 1,
      default: 250,
      validate: {
        validator: Number.isInteger,
        message: 'totalPages must be an integer',
      },
    },
    coverImageUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    publicationYear: {
      type: Number,
      default: null,
    },
  },
  { timestamps: true }
);

wishlistItemSchema.index({ userId: 1, createdAt: -1 });
wishlistItemSchema.index({ userId: 1, title: 1 });

export const WishlistItem: Model<IWishlistItem> =
  mongoose.models.WishlistItem ?? mongoose.model<IWishlistItem>('WishlistItem', wishlistItemSchema);
