"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import {
  createCategory,
  createDish,
  createGroup,
  createOption,
  deleteCategory,
  deleteDish,
  deleteGroup,
  deleteOption,
  setDishAvailable,
  updateCategory,
  updateDish,
  updateGroup,
  updateOption,
  type DishInput,
  type GroupInput,
} from "../lib/catalog-service";

async function requireAdmin() {
  const session = await auth();
  const role = session?.user?.role;
  if (role !== "ADMIN" && role !== "SYSTEM_ADMIN") throw new UserFacingError("Only admins can change the menu.");
}

// Menu changes show to customers straight away.
const refresh = () => {
  revalidatePath("/");
  revalidatePath("/admin/catalog");
  revalidatePath("/admin/menu");
};

const run = <T>(fn: () => Promise<T>) =>
  guard(async () => {
    await requireAdmin();
    const r = await fn();
    refresh();
    return r;
  });

export async function createCategoryAction(title: string, isFeatured?: boolean) {
  return run(async () => void (await createCategory(title, isFeatured)));
}
export async function updateCategoryAction(id: string, patch: { title?: string; isFeatured?: boolean; displayOrder?: number }) {
  return run(() => updateCategory(id, patch));
}
export async function deleteCategoryAction(id: string) {
  return run(() => deleteCategory(id));
}

export async function createDishAction(input: DishInput) {
  return run(async () => void (await createDish(input)));
}
export async function updateDishAction(id: string, input: DishInput) {
  return run(() => updateDish(id, input));
}
export async function setDishAvailableAction(id: string, available: boolean) {
  return run(() => setDishAvailable(id, available));
}
export async function deleteDishAction(id: string) {
  return run(() => deleteDish(id));
}

export async function createGroupAction(menuItemId: string, input: GroupInput) {
  return run(async () => void (await createGroup(menuItemId, input)));
}
export async function updateGroupAction(id: string, input: GroupInput) {
  return run(() => updateGroup(id, input));
}
export async function deleteGroupAction(id: string) {
  return run(() => deleteGroup(id));
}

export async function createOptionAction(groupId: string, name: string, priceDelta: number) {
  return run(async () => void (await createOption(groupId, name, priceDelta)));
}
export async function updateOptionAction(id: string, patch: { name?: string; priceDelta?: number; isAvailable?: boolean }) {
  return run(() => updateOption(id, patch));
}
export async function deleteOptionAction(id: string) {
  return run(() => deleteOption(id));
}
