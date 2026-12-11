import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface ITeam {
  workspaceId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  color: string;
  leadId: mongoose.Types.ObjectId;
  memberIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export interface TeamDocument extends ITeam, Document {
  _id: mongoose.Types.ObjectId;
}

export interface TeamDto {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  color: string;
  leadId: string;
  memberIds: string[];
  createdAt: string;
}

const teamSchema = new Schema<TeamDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 64,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
    color: {
      type: String,
      default: "#6366F1",
      trim: true,
      maxlength: 20,
    },
    leadId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    memberIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 200,
        message: "A team cannot exceed 200 members.",
      },
    },
  },
  {
    timestamps: true,
    collection: "teams",
  }
);

teamSchema.index({ workspaceId: 1, name: 1 }, { unique: true });
teamSchema.index({ workspaceId: 1, leadId: 1 });
teamSchema.index({ workspaceId: 1, memberIds: 1 });

export const TeamModel: Model<TeamDocument> =
  (mongoose.models.Team as Model<TeamDocument> | undefined) ??
  mongoose.model<TeamDocument>("Team", teamSchema);

export function toTeamDto(doc: unknown): TeamDto {
  return serializeDocument<TeamDto>(doc, ["updatedAt"]);
}
