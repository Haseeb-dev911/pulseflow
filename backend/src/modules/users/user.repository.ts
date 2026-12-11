import type { ClientSession } from "mongoose";
import type { UserStatus } from "../../shared/types/common.js";
import { UserModel, type UserDocument } from "./user.model.js";

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  title?: string;
  department?: string;
  avatarColor?: string;
  initials: string;
  timezone?: string;
  status?: UserStatus;
  emailVerified?: boolean;
  hasCompletedOnboarding?: boolean;
}

export interface UpdateUserProfileInput {
  name?: string;
  title?: string;
  department?: string;
  timezone?: string;
  avatarColor?: string;
  initials?: string;
}

export class UserRepository {
  async findById(
    userId: string,
    session?: ClientSession
  ): Promise<UserDocument | null> {
    const query = UserModel.findById(userId);
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdWithPassword(
    userId: string,
    session?: ClientSession
  ): Promise<UserDocument | null> {
    const query = UserModel.findById(userId).select("+passwordHash");
    if (session) query.session(session);
    return query.exec();
  }

  async findByEmail(
    email: string,
    session?: ClientSession
  ): Promise<UserDocument | null> {
    const query = UserModel.findOne({ email: email.toLowerCase().trim() });
    if (session) query.session(session);
    return query.exec();
  }

  async findByEmailWithPassword(
    email: string,
    session?: ClientSession
  ): Promise<UserDocument | null> {
    const query = UserModel.findOne({
      email: email.toLowerCase().trim(),
    }).select("+passwordHash");
    if (session) query.session(session);
    return query.exec();
  }

  async findByIds(
    userIds: readonly string[],
    session?: ClientSession
  ): Promise<UserDocument[]> {
    if (userIds.length === 0) return [];
    const query = UserModel.find({ _id: { $in: userIds } });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateUserInput,
    session?: ClientSession
  ): Promise<UserDocument> {
    const [created] = await UserModel.create(
      [
        {
          ...input,
          email: input.email.toLowerCase().trim(),
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async updateProfile(
    userId: string,
    input: UpdateUserProfileInput,
    session?: ClientSession
  ): Promise<UserDocument | null> {
    const query = UserModel.findByIdAndUpdate(
      userId,
      { $set: input },
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async markEmailVerified(
    userId: string,
    session?: ClientSession
  ): Promise<UserDocument | null> {
    const query = UserModel.findByIdAndUpdate(
      userId,
      {
        $set: {
          emailVerified: true,
          status: "ACTIVE",
          lastActiveAt: new Date(),
        },
      },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async markOnboardingCompleted(
    userId: string,
    session?: ClientSession
  ): Promise<UserDocument | null> {
    const query = UserModel.findByIdAndUpdate(
      userId,
      { $set: { hasCompletedOnboarding: true } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
    session?: ClientSession
  ): Promise<UserDocument | null> {
    const query = UserModel.findByIdAndUpdate(
      userId,
      { $set: { passwordHash } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async updateLastActiveAt(userId: string): Promise<void> {
    await UserModel.updateOne(
      { _id: userId },
      { $set: { lastActiveAt: new Date() } }
    ).exec();
  }
}

export const userRepository = new UserRepository();
