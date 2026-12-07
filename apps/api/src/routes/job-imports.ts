import { type Request, Router } from "express";

import { asyncHandler } from "../lib/http.js";
import { LinkedinJobImportService } from "../services/job-imports/linkedin-job-import-service.js";
import { previewLinkedinJob, saveLinkedinJob } from "../services/job-imports/linkedin-preview.js";

type AuthenticatedRequest = Request & { auth: { email: string } };
type LinkedinJobImportServiceLike = Pick<LinkedinJobImportService, "importFromLinkedin">;
type LinkedinJobImportServiceFactory = () => LinkedinJobImportServiceLike;

let linkedinJobImportServiceFactory: LinkedinJobImportServiceFactory = () => new LinkedinJobImportService();

export function setLinkedinJobImportServiceFactoryForTests(factory: LinkedinJobImportServiceFactory) {
  linkedinJobImportServiceFactory = factory;
}

export function resetLinkedinJobImportServiceFactoryForTests() {
  linkedinJobImportServiceFactory = () => new LinkedinJobImportService();
}

export const jobImportsRouter = Router();

jobImportsRouter.post(
  "/linkedin",
  asyncHandler(async (request, response) => {
    const result = await linkedinJobImportServiceFactory().importFromLinkedin(
      request.body,
      (request as AuthenticatedRequest).auth.email
    );
    response.status(result.created ? 201 : 200).json(result);
  })
);

jobImportsRouter.post(
  "/linkedin/preview",
  asyncHandler<AuthenticatedRequest>(async (req, res) => {
    res.json(await previewLinkedinJob(req.body, req.auth.email));
  })
);

jobImportsRouter.post(
  "/linkedin/save",
  asyncHandler<AuthenticatedRequest>(async (req, res) => {
    try {
      res.json(await saveLinkedinJob(req.body, req.auth.email));
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "DUPLICATE_OPPORTUNITY") {
        res.status(409).json({ message: error.message });
        return;
      }
      throw error;
    }
  })
);
