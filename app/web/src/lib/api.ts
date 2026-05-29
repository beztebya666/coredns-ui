async function handle(res: Response) {
  const txt = await res.text();
  let data: any = null;
  try {
    data = txt ? JSON.parse(txt) : null;
  } catch {
    data = { error: txt };
  }
  if (!res.ok) throw new Error((data && data.error) || res.statusText);
  return data;
}

export async function getJSON<T = any>(path: string): Promise<T> {
  return handle(await fetch(path, { headers: { "Content-Type": "application/json" } }));
}

export async function postJSON<T = any>(path: string, body?: any): Promise<T> {
  return handle(
    await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    })
  );
}

export async function putJSON<T = any>(path: string, body?: any): Promise<T> {
  return handle(
    await fetch(path, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    })
  );
}
