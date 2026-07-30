import { getTemplateSource } from "../constants.js";
import type { Step } from "../core/context.js";
import { CliError } from "../core/errors.js";

export const downloadTemplate: Step = async (ctx, ports) => {
  const spinner = ports.log.taskSpinner({ leadingBlank: true });
  spinner.start("Downloading template…");
  try {
    await ports.template.download(getTemplateSource(ctx.dbChoice), ctx.appDir);
    spinner.stop("Template downloaded");
  } catch (err) {
    spinner.error("Template download failed");
    throw new CliError("Failed to download template", undefined, err);
  }
  return {};
};
