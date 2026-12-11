// Next.js API route support: https://nextjs.org/docs/api-routes/introduction
import type { NextApiRequest, NextApiResponse } from "next";

type Data = {
  result: object;
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Data>,
) {
  try {
    const tes = await fetch("https://bored-api.appbrewery.com/random");
    const data = await tes.json();
    console.log(data);
    res.status(200).json({ result: data });
  } catch (error) {
    res
      .status(500)
      .json({ result: { message: "Failed to fetch data", err: error } });
  }
}
