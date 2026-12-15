import { isTest } from "../../config/env.js";
import { automationEngine } from "./services/automation-engine.service.js";
import { automationExecutionRepository } from "./services/automation-execution.repository.js";
import { communicationRules } from "./triggers/communication.triggers.js";
import { formRules } from "./triggers/form.triggers.js";
import { scheduleRules } from "./triggers/schedule.triggers.js";
import { subtaskDependencyRules } from "./triggers/subtask-dependency.triggers.js";
import { taskRules } from "./triggers/task.triggers.js";
import { workspaceProjectRules } from "./triggers/workspace-project.triggers.js";
import { automationSchedulerWorker } from "./workers/automation-scheduler.worker.js";

let automationModuleInitialized = false;

export function registerPredefinedAutomations(): void {
  automationEngine.registerRules([
    ...taskRules,
    ...subtaskDependencyRules,
    ...formRules,
    ...workspaceProjectRules,
    ...communicationRules,
    ...scheduleRules,
  ]);
  automationEngine.start();
}

export function initAutomationModule(): void {
  if (automationModuleInitialized) return;
  registerPredefinedAutomations();
  automationModuleInitialized = true;
}

export function startAutomationWorker(): void {
  initAutomationModule();
  if (!isTest) {
    automationSchedulerWorker.start();
  }
}

export function stopAutomationWorker(): void {
  automationSchedulerWorker.stop();
  automationEngine.stop();
  automationModuleInitialized = false;
}

export async function cleanupWorkspaceAutomations(
  workspaceId: string
): Promise<void> {
  await automationExecutionRepository.deleteAllInWorkspace(workspaceId);
}

export { automationsRouter } from "./automation.routes.js";
export { domainEventBus } from "./events/domain-event-bus.js";
export { automationEngine } from "./services/automation-engine.service.js";
export { automationSchedulerWorker } from "./workers/automation-scheduler.worker.js";
