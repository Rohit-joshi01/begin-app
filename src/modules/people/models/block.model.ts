import { Schema, model, type Model, type Types } from "mongoose";

/**
 * One user blocking another (both are Auth ids). A block hides each person
 * from the other everywhere in People, in both directions. There is no block
 * button yet; it arrives with Messages.
 */
export interface IBlock {
  _id?: Types.ObjectId;
  blockerId: Types.ObjectId;
  blockedId: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

export const blockSchema = new Schema<IBlock>(
  {
    blockerId: { type: Schema.Types.ObjectId, ref: "Auth", required: true },
    blockedId: { type: Schema.Types.ObjectId, ref: "Auth", required: true, index: true },
  },
  { timestamps: true }
);

blockSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });

export type BlockModel = Model<IBlock>;
export const Block: BlockModel = model<IBlock>("Block", blockSchema);

export default Block;
