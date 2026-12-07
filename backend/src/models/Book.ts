import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type BookStatus = 'AVAILABLE' | 'READING' | 'LENT_OUT';

export interface IBook extends Document {
  userId: Types.ObjectId;
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  currentPage: number;
  coverImageUrl: string;
  categoryId: Types.ObjectId;
  shelfId: Types.ObjectId;
  status: BookStatus;
  createdAt: Date;
  updatedAt: Date;
}

const bookSchema = new Schema<IBook>(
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
      validate: {
        validator: Number.isInteger,
        message: 'totalPages must be an integer',
      },
    },
    currentPage: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'currentPage must be an integer',
      },
    },
    coverImageUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    shelfId: {
      type: Schema.Types.ObjectId,
      ref: 'Shelf',
      required: true,
    },
    status: {
      type: String,
      enum: ['AVAILABLE', 'READING', 'LENT_OUT'],
      default: 'AVAILABLE',
      required: true,
    },
  },
  { timestamps: true }
);

bookSchema.index({ userId: 1, title: 1 });
bookSchema.index({ userId: 1, categoryId: 1 });
bookSchema.index({ userId: 1, shelfId: 1 });
bookSchema.index({ userId: 1, status: 1 });

export const Book: Model<IBook> =
  mongoose.models.Book ?? mongoose.model<IBook>('Book', bookSchema);
