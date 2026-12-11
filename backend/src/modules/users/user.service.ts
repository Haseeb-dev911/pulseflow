import { AppError } from "../../shared/errors/app-error.js";
import { generateInitials } from "../../shared/utils/slug.js";
import { toUserDto, type UserDto } from "./user.model.js";
import { userRepository } from "./user.repository.js";
import type { UpdateMeDto } from "./user.validation.js";

export class UserService {
  async updateMe(userId: string, input: UpdateMeDto): Promise<UserDto> {
    const updatePayload: Record<string, unknown> = {};

    if (input.name !== undefined) {
      updatePayload.name = input.name;
      updatePayload.initials = generateInitials(input.name, 2);
    }
    if (input.title !== undefined) {
      updatePayload.title = input.title;
    }
    if (input.department !== undefined) {
      updatePayload.department = input.department;
    }
    if (input.timezone !== undefined) {
      updatePayload.timezone = input.timezone;
    }
    if (input.avatarColor !== undefined) {
      updatePayload.avatarColor = input.avatarColor;
    }

    const updated =
      Object.keys(updatePayload).length > 0
        ? await userRepository.updateProfile(userId, updatePayload)
        : await userRepository.findById(userId);

    if (!updated) {
      throw AppError.notFound("User account not found.");
    }

    return toUserDto(updated);
  }
}

export const userService = new UserService();
