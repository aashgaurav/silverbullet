import { Router, type IRouter, type Response } from "express";
import {
  CreateGymProfileBody,
  CreateGymProfileResponse,
  DeleteGymProfileParams,
  ListGymProfilesResponse,
  UpdateGymProfileBody,
  UpdateGymProfileParams,
  UpdateGymProfileResponse,
} from "@workspace/api-zod";
import {
  createGymProfileForUser,
  deleteGymProfileForUser,
  GymProfileConflictError,
  GymProfileNotFoundError,
  listGymProfilesForUser,
  updateGymProfileForUser,
} from "../lib/gym-profiles";

const router: IRouter = Router();

function sendGymProfileError(error: unknown, res: Response): boolean {
  if (error instanceof GymProfileConflictError) {
    res.status(409).json({ error: error.message });
    return true;
  }
  if (error instanceof GymProfileNotFoundError) {
    res.status(404).json({ error: error.message });
    return true;
  }
  return false;
}

router.get("/gym-profiles", async (req, res): Promise<void> => {
  const profiles = await listGymProfilesForUser(req.appUser!.clerkUserId);
  res.json(ListGymProfilesResponse.parse(profiles));
});

router.post("/gym-profiles", async (req, res): Promise<void> => {
  const parsed = CreateGymProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const name = parsed.data.name.trim();
  const equipmentItems = parsed.data.equipmentItems.map((item) => ({
    ...item,
    label: item.label.trim(),
    details: item.details?.trim() || null,
  }));
  if (!name || equipmentItems.some((item) => !item.label)) {
    res.status(400).json({ error: "Profile and equipment names cannot be blank." });
    return;
  }

  try {
    const profile = await createGymProfileForUser(req.appUser!.clerkUserId, {
      ...parsed.data,
      name,
      equipmentItems,
    });
    res.status(201).json(CreateGymProfileResponse.parse(profile));
  } catch (error) {
    if (sendGymProfileError(error, res)) return;
    throw error;
  }
});

router.patch("/gym-profiles/:id", async (req, res): Promise<void> => {
  const params = UpdateGymProfileParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateGymProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (Object.keys(parsed.data).length === 0) {
    res.status(400).json({ error: "Provide at least one profile field to update." });
    return;
  }

  const name = parsed.data.name?.trim();
  const equipmentItems = parsed.data.equipmentItems?.map((item) => ({
    ...item,
    label: item.label.trim(),
    details: item.details?.trim() || null,
  }));
  if (name === "" || equipmentItems?.some((item) => !item.label)) {
    res.status(400).json({ error: "Profile and equipment names cannot be blank." });
    return;
  }

  try {
    const profile = await updateGymProfileForUser(req.appUser!.clerkUserId, params.data.id, {
      ...parsed.data,
      ...(name !== undefined ? { name } : {}),
      ...(equipmentItems !== undefined ? { equipmentItems } : {}),
    });
    res.json(UpdateGymProfileResponse.parse(profile));
  } catch (error) {
    if (sendGymProfileError(error, res)) return;
    throw error;
  }
});

router.delete("/gym-profiles/:id", async (req, res): Promise<void> => {
  const params = DeleteGymProfileParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    await deleteGymProfileForUser(req.appUser!.clerkUserId, params.data.id);
    res.sendStatus(204);
  } catch (error) {
    if (sendGymProfileError(error, res)) return;
    throw error;
  }
});

export default router;
