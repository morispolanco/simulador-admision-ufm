
import { GoogleGenAI, Type } from "@google/genai";
import { Question, TestType } from '../types';
import { shuffle } from '../utils/shuffle';

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
    throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const questionSchema = {
    type: Type.OBJECT,
    properties: {
        id: { type: Type.INTEGER, description: "Número de la pregunta" },
        section: { type: Type.STRING, description: "Sección a la que pertenece la pregunta" },
        text: { type: Type.STRING, description: "El enunciado de la pregunta." },
        options: {
            type: Type.ARRAY,
            description: "Un arreglo de 4 a 5 posibles respuestas.",
            items: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.STRING, description: "Letra de la opción (A, B, C, D, E)" },
                    text: { type: Type.STRING, description: "Texto de la opción de respuesta." }
                },
                required: ["id", "text"]
            }
        },
        correctAnswerId: { type: Type.STRING, description: "La letra ID de la respuesta correcta." },
        explanation: { type: Type.STRING, description: "Una explicación clara y concisa de por qué la respuesta es correcta." }
    },
    required: ["id", "section", "text", "options", "correctAnswerId", "explanation"]
};

const getPromptForTest = (testType: TestType, section: string, count: number): string => {
    switch (testType) {
        case TestType.PAA:
            return `Genera ${count} preguntas de opción múltiple para la sección "${section}" de la prueba PAA (Prueba de Aptitud Académica) de la UFM. Las preguntas deben ser de dificultad universitaria y variada. No repitas preguntas.`;
        case TestType.OTIS:
            return `Genera ${count} preguntas de opción múltiple para un examen tipo OTIS, enfocadas en "${section}". Las preguntas deben ser de dificultad universitaria y variada. No repitas preguntas.`;
        default:
            return `Genera ${count} preguntas de examen de admisión.`;
    }
}

export const generateQuestions = async (testType: TestType, sections: string[], questionsPerSection: { [key: string]: number }): Promise<Question[]> => {
    try {
        console.log(`Generating questions for ${testType}`);
        const allQuestions: Question[] = [];
        let globalId = 1;

        for (const section of sections) {
            const count = questionsPerSection[section];
            if (count === 0) continue;
            
            const prompt = getPromptForTest(testType, section, count);
            console.log(`Requesting ${count} questions for section: ${section}`);

            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: prompt,
                config: {
                    responseMimeType: "application/json",
                    responseSchema: {
                        type: Type.ARRAY,
                        items: questionSchema
                    },
                    temperature: 0.8, // Add some creativity
                },
            });

            const jsonText = response.text.trim();
            const sectionQuestions: Omit<Question, 'id' | 'section'>[] = JSON.parse(jsonText);

            sectionQuestions.forEach(q => {
                allQuestions.push({
                    ...q,
                    id: globalId++,
                    section: section,
                    options: shuffle(q.options) // Randomize answer options
                });
            });
        }
        
        console.log(`Generated a total of ${allQuestions.length} questions.`);
        return shuffle(allQuestions); // Randomize the order of all questions
    } catch (error) {
        console.error("Error generating questions with Gemini:", error);
        throw new Error("Failed to generate questions. The API may be unavailable or the response was malformed.");
    }
};
