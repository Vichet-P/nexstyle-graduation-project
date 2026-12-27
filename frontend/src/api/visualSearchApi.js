import axiosClient from "./axiosClient";

export async function searchByImage(file, signal) {
  const form = new FormData();
  form.append("image", file);
  const response = await axiosClient.post("/visual-search?limit=8", form, { signal, timeout: 45000 });
  return response.data;
}
