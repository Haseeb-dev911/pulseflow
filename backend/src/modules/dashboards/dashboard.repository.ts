import type { ClientSession } from "mongoose";
import {
  DashboardModel,
  type DashboardDocument,
  type IDashboardWidget,
} from "./dashboard.model.js";

export interface CreateDashboardRepoInput {
  workspaceId: string;
  name: string;
  description: string;
  isShared: boolean;
  isPinned: boolean;
  createdById: string;
  widgets: IDashboardWidget[];
}

export class DashboardRepository {
  async findVisibleForUser(
    workspaceId: string,
    userId: string,
    session?: ClientSession
  ): Promise<DashboardDocument[]> {
    const query = DashboardModel.find({
      workspaceId,
      $or: [{ isShared: true }, { createdById: userId }],
    }).sort({ isPinned: -1, updatedAt: -1 });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    dashboardId: string,
    session?: ClientSession
  ): Promise<DashboardDocument | null> {
    const query = DashboardModel.findOne({ _id: dashboardId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateDashboardRepoInput,
    session?: ClientSession
  ): Promise<DashboardDocument> {
    const [created] = await DashboardModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    dashboardId: string,
    update: Record<string, unknown>,
    session?: ClientSession
  ): Promise<DashboardDocument | null> {
    const query = DashboardModel.findOneAndUpdate(
      { _id: dashboardId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    dashboardId: string,
    session?: ClientSession
  ): Promise<DashboardDocument | null> {
    const query = DashboardModel.findOneAndDelete({
      _id: dashboardId,
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = DashboardModel.deleteMany({ workspaceId });
    if (session) query.session(session);
    await query.exec();
  }
}

export const dashboardRepository = new DashboardRepository();
