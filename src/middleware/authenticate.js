import jwt from "jsonwebtoken";
import { config } from "../config.js";

const authenticate = (req, res, next) => {
    const authorization = req.headers.authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
        return res.status(401).json({
            error: "Authentication required",
        });
    }

    const token = authorization.slice(7);

    try {
        
        const payload = jwt.verify(token , config.jwtSecret, {
            algorithms: ["HS256"],
        });
    
        req.user = {
            id: payload.sub,
        };
    
        next();

    } catch (error) {
        return res.status(401).json({
            error: "Invalid or expired token"
        });
    }
};

export default authenticate;