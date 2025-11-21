const express = require('express');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt-nodejs');
const cors = require('cors');
const knex = require('knex');

const db = knex({
    // Enter your own database information here based on what you created
    client: 'pg',
    connection: {
        host: '127.0.0.1',
        user: 'GSaintAubin',
        password: '',
        database: 'smart-brain'
    }
});

const app = express();

app.use(cors())
app.use(express.json());

// --- 1. SIGNIN ROUTE ---
app.post('/signin', (req, res) => {
    // LINES BETWEEN ADDED TO CHECK FOR EMPTY FIELDS//
    const { email, password } = req.body;
    if (email === '' || password === '') {
        return res.status(400).json('incorrect form submission');
    }
    // LINES BETWEEN ADDED TO CHECK FOR EMPTY FIELDS//
    db.select('email', 'hash').from('login')
        .where('email', '=', email)
        .then(data => {
            const isValid = bcrypt.compareSync(req.body.password, data[0].hash);
            if (isValid) {
                return db.select('*').from('users')
                    .where('email', '=', email)
                    .then(user => {
                        res.json(user[0])
                    })
                    .catch(err => res.status(400).json('unable to get user'))
            } else {
                res.status(400).json('wrong credentials')
            }
        })
        .catch(err => res.status(400).json('wrong credentials'))
})

// --- 2. REGISTER ROUTE ---
app.post('/register', (req, res) => {
    const { email, name, password } = req.body;
    // LINES BETWEEN ADDED TO CHECK FOR EMPTY FIELDS//
    if (email === '' || name === '' || password === '') {
        return res.status(400).json('incorrect form submission');
    }
    // LINES BETWEEN ADDED TO CHECK FOR EMPTY FIELDS//
    const hash = bcrypt.hashSync(password);
    db.transaction(trx => {
        trx.insert({
            hash: hash,
            email: email
        })
            .into('login')
            .returning('email')
            .then(loginEmail => {
                return trx('users')
                    .returning('*')
                    .insert({
                        // If you are using knex.js version 1.0.0 or higher this now returns an array of objects. Therefore, the code goes from:
                        // loginEmail[0] --> this used to return the email
                        // TO
                        // loginEmail[0].email --> this now returns the email
                        email: loginEmail[0].email,
                        name: name,
                        joined: new Date()
                    })
                    .then(user => {
                        res.json(user[0]);
                    })
            })
            .then(trx.commit)
            .catch(trx.rollback)
    })
        .catch(err => res.status(400).json('unable to register'))
})

// --- 3. PROFILE ROUTE ---
app.get('/profile/:id', (req, res) => {
    const { id } = req.params;
    db.select('*').from('users').where({ id })
        .then(user => {
            if (user.length) {
                res.json(user[0])
            } else {
                res.status(400).json('Not found')
            }
        })
        .catch(err => res.status(400).json('error getting user'))
})

// --- 4. IMAGE ENTRIES (COUNTER) ROUTE ---
// This route is only for INCREMENTING the entries count in the database.
app.put('/image', (req, res) => {
    const { id } = req.body;
    db('users').where('id', '=', id)
        .increment('entries', 1)
        .returning('entries')
        .then(entries => {
            res.json(entries[0].entries);
        })
        .catch(err => res.status(400).json('unable to get entries'))
})


// --- 5. IMAGEURL (DETECTION) ROUTE - This is the corrected placement! ---
// This route is only for calling the Clarifai API and returning the detection result.
app.post('/imageurl', async (req, res) => {
    const { default: fetch } = await import('node-fetch');
    const PAT = 'c8cae4f9cf87401ebda72b60fc35f262';
    const USER_ID = 'clarifai';
    const APP_ID = 'main';
    const MODEL_ID = 'face-detection';
    const MODEL_VERSION_ID = '6dc7e46bc9124c5c8824be4822abe105';

    const raw = JSON.stringify({
        user_app_id: {
            user_id: USER_ID,
            app_id: APP_ID
        },
        inputs: [
            {
                data: {
                    image: {
                        url: req.body.input
                    }
                }
            }
        ]
    });

    fetch(`https://api.clarifai.com/v2/models/${MODEL_ID}/versions/${MODEL_VERSION_ID}/outputs`, {
        method: 'POST',
        headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'Authorization': 'Key ' + PAT
        },
        body: raw
    })
        .then(apiRes => apiRes.json())
        .then(data => res.json(data))
        .catch(err => res.status(400).json('Unable to work with Clarifai API'));
});


app.listen(3000, () => {
    console.log('app is running on port 3000');
})