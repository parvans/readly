import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface ILoan extends Document {
  userId: Types.ObjectId;
  bookId: Types.ObjectId;
  borrowerName: string;
  lentDate: Date;
  dueDate: Date | null;
  returnedDate: Date | null;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const loanSchema = new Schema<ILoan>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bookId: {
      type: Schema.Types.ObjectId,
      ref: 'Book',
      required: true,
      index: true,
    },
    borrowerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    lentDate: {
      type: Date,
      required: true,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    returnedDate: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
  },
  { timestamps: true }
);

loanSchema.index({ userId: 1, returnedDate: 1 });
loanSchema.index({ bookId: 1, returnedDate: 1 });

export const Loan: Model<ILoan> =
  mongoose.models.Loan ?? mongoose.model<ILoan>('Loan', loanSchema);
